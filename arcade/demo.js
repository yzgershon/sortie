// Standalone build. Contains no Firebase initialization, auth, or journal.
(function(){
  const host=document.querySelector('main');
  function again(){window.Shahak.mount(host,{standalone:true,onExit:again});}
  again();
})();
