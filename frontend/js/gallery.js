(()=>{
const find=s=>document.querySelector(s);
const menu=find('#menu'),nav=find('nav'),stage=find('.stage'),door=find('#door');
function toggle(open){
 nav.classList.toggle('open',open);
 menu.setAttribute('aria-expanded',open);
}
menu.onclick=()=>toggle(!nav.classList.contains('open'));
nav.onclick=()=>toggle(false);
let manual=null;
function travel(){
 const t=matchMedia('(prefers-reduced-motion: reduce)').matches?0:Math.min(1,scrollY/(stage.offsetHeight*.82));
 const amount=manual??Math.min(100,78+t*90);
 stage.style.setProperty('--open',amount+'%');
 stage.style.setProperty('--zoom',1+t*t*.46);
 find('.hero').style.opacity=Math.max(0,1-t*1.8);
 find('.hero').inert=t>.54;
 door.textContent=amount>=99?'Close doors':'Open doors';
}
door.onclick=()=>{manual=door.textContent==='Close doors'?0:100;travel()};
addEventListener('scroll',()=>{manual=null;travel()},{passive:true});
addEventListener('resize',travel);travel();
const choices=document.querySelectorAll('.choices button');
choices.forEach(button=>button.onclick=()=>{
 const name=button.textContent;
 find('#sample').src='frontend/images/studio/'+name.toLowerCase()+'.jpg';
 find('#sample').alt=name+' cabin';
 find('#finish').textContent=name;
 choices.forEach(item=>item.setAttribute('aria-pressed',item===button));
});
addEventListener('keydown',event=>{
 if(event.target.matches('input,textarea,select')||event.metaKey||event.ctrlKey||event.altKey)return;
 if(/^[0-6]$/.test(event.key))find('#floor-'+event.key).scrollIntoView();
 if(event.key==='Escape')toggle(false);
});
    const quickForm = document.getElementById("lobbyQuickContact");
    if (quickForm) {
        quickForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            try {
                const res = await LavishAPI.post("/api/public/contact", {
                    name: document.getElementById("lcName").value.trim(),
                    email: document.getElementById("lcEmail").value.trim(),
                    phone: document.getElementById("lcPhone").value.trim(),
                    subject: document.getElementById("lcSubject").value.trim(),
                    message: document.getElementById("lcMessage").value.trim()
                }, { auth: false });
                LavishUI.toast(res.message || "Consultation request sent!", "success");
                quickForm.reset();
            } catch (err) {
                LavishUI.toast(err.message || "Unable to submit request.", "error");
            }
        });
    }
})();
