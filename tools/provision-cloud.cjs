/* Trusted operator tool. Preview by default; --apply writes enrollment only.
 * Input must be private/untracked. Uses Application Default Credentials; no key
 * or roster is generated in the public app. Does not delete or rewrite flights. */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const args=process.argv.slice(2),arg=k=>args[args.indexOf(k)+1];
if(!args.includes('--project')||!args.includes('--roster'))throw Error('Usage: node tools/provision-cloud.cjs --project ID --roster dev/cloud-roster.json [--apply]');
const project=arg('--project'),file=path.resolve(arg('--roster'));
if(!/^[a-z][a-z0-9-]{5,61}$/.test(project))throw Error('Invalid project ID');
const root=path.resolve(__dirname,'..'),privateRoot=path.join(root,'dev')+path.sep;
if(!file.startsWith(privateRoot))throw Error('Roster must be inside ignored dev/');
const roster=JSON.parse(fs.readFileSync(file,'utf8'));
function email(v){const s=String(v||'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))throw Error('Invalid roster email');return s;}
const instructor=email(roster.instructor.email),seen=new Set([instructor]);
if(!roster.instructor.name||!Array.isArray(roster.cadets))throw Error('Missing instructor name/cadets array');
const rows=roster.cadets.map(r=>{
 const e=email(r.email);if(seen.has(e))throw Error('Duplicate roster account');seen.add(e);
 if(!r.name||!['rishoni','mitkadem'].includes(r.course))throw Error('Each cadet needs a name and a valid course');
 return {...r,email:e};
});
// Testers use normal non-privileged sync and the course picker, but have
// no instructor assignment. Explicit selection avoids touching the roster.
const testersOnly=args.includes('--testers-only');
const testers=(roster.testers||[]).map(r=>{
 const e=email(r.email);if(seen.has(e))throw Error('Duplicate roster account');seen.add(e);
 if(!r.name)throw Error('Each tester needs a name');
 return {name:r.name,email:e};
});
if(testersOnly&&!testers.length)throw Error('No testers listed');
console.log(JSON.stringify({project,instructors:testersOnly?0:1,cadets:testersOnly?0:rows.length,testers:testersOnly?testers.length:0,apply:args.includes('--apply'),flightsChanged:false},null,2));
if(!args.includes('--apply')){console.log('Preview only. No cloud calls made.');process.exit(0);}
if(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('This operator tool is for explicit real-project provisioning, not mixed emulator state');
const {initializeApp,applicationDefault}=require('firebase-admin/app'),{getAuth}=require('firebase-admin/auth'),{getFirestore}=require('firebase-admin/firestore');
initializeApp({credential:applicationDefault(),projectId:project});
const auth=getAuth(),db=getFirestore();
async function account(address,name){
 try{return await auth.getUserByEmail(address);}catch(e){if(e.code!=='auth/user-not-found')throw e;}
 return auth.createUser({uid:'sortie-'+crypto.createHash('sha256').update(address).digest('hex').slice(0,40),email:address,displayName:name,emailVerified:false});
}
async function enroll(uid,role){
 const ref=db.doc('access/'+uid);
 await db.runTransaction(async tx=>{
  const prior=await tx.get(ref);
  if(prior.exists){
   if(prior.data().role!==role)throw Error('Existing role differs; explicit review required');
   // Never reactivate revoked users or erase session-revocation timestamps.
   return;
  }
  tx.create(ref,{role,active:true});
 });
}
(async()=>{
 if(testersOnly){
  for(const row of testers){
   const user=await account(row.email,row.name);
   if(user.disabled)throw Error('Tester disabled. Review existing enrollment.');
   const member=db.doc('access/'+user.uid),profile=db.doc('cadets/'+user.uid);
   await db.runTransaction(async tx=>{
    const [access,cadet]=await Promise.all([tx.get(member),tx.get(profile)]);
    if(access.exists||cadet.exists){
     if(!access.exists||!cadet.exists||access.get('role')!=='cadet'||access.get('tester')!==true||
        access.get('active')!==true||cadet.get('instructorId')!==null||cadet.get('tester')!==true||
        cadet.get('email')!==row.email)throw Error('Existing enrollment differs. No reassignment or reactivation.');
     return;
    }
    tx.create(member,{role:'cadet',tester:true,active:true});
    tx.create(profile,{...row,tester:true,course:null,instructorId:null});
   });
  }
  console.log('Tester enrollment checked. No instructor assignments or flight records changed.');
  return;
 }
 const teacher=await account(instructor,roster.instructor.name);
 await enroll(teacher.uid,'instructor');
 for(const row of rows){
  const cadet=await account(row.email,row.name);
  // Refuse to silently reassign an existing enrollment.
  const ref=db.doc('cadets/'+cadet.uid),prior=await ref.get();
  if(prior.exists&&prior.data().instructorId!==teacher.uid)throw Error('Existing instructor assignment differs; review before changing it');
  await ref.set({name:row.name,email:row.email,course:row.course,instructorId:teacher.uid}, {merge:true});
  await enroll(cadet.uid,'cadet');
 }
 console.log('Enrollment ready. No training records were uploaded, changed or deleted.');
})().catch(e=>{console.error(e.message);process.exitCode=1;});
