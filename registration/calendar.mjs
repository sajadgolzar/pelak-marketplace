export function statusAt({start, end, closed, capacity}, now=Date.now()) {
  const starts=Date.parse(start), ends=end?Date.parse(end):Infinity, closure=closed?Date.parse(closed):Infinity;
  if (!Number.isFinite(starts) || Number.isNaN(ends) || Number.isNaN(closure) || !Number.isFinite(now) || ends<=starts) return 'unknown';
  if (now>=closure || now>=ends) return 'closed';
  if (now<starts) return 'scheduled';
  if (!end || capacity==='true') return end?'capacity':'unknown';
  return 'window';
}
const labels={
  unknown:'وضعیت فعلی نامشخص؛ استعلام از سامانهٔ رسمی',
  closed:'پایان مهلت یا بسته‌شدن اعلام‌شده',
  scheduled:'هنوز به زمان شروع اعلام‌شده نرسیده',
  capacity:'در بازهٔ اعلام‌شده؛ ظرفیت تأیید نشده',
  window:'در بازهٔ اعلام‌شده؛ وضعیت سامانه را بررسی کنید'
};
function refresh(){
  for(const card of document.querySelectorAll('.registration-card')){
    const state=statusAt(card.dataset), badge=card.querySelector('.registration-status'), link=card.querySelector('.registration-link');
    if(badge.dataset.state!==state){badge.textContent=labels[state];badge.dataset.state=state;}
    const label=state==='closed'?'مشاهدهٔ سامانهٔ رسمی ←':'بررسی وضعیت و ثبت‌نام در سامانهٔ رسمی ←';
    if(link.textContent!==label)link.textContent=label;
  }
}
if(typeof document!=='undefined'){
  try {
    const day=new Intl.DateTimeFormat('fa-IR-u-ca-persian',{timeZone:'Asia/Tehran',dateStyle:'long'});
    const clock=new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
    for(const t of document.querySelectorAll('.registration-card time')){
      const full=t.dateTime.includes('T'), d=new Date(full?t.dateTime:t.dateTime+'T12:00:00+03:30');
      if(!Number.isNaN(+d))t.textContent=day.format(d)+(full?'، ساعت '+clock.format(d):'');
    }
  } catch { /* Keep explicit timestamps when localization is unavailable. */ }
  refresh();
  setInterval(refresh,1000);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
}
