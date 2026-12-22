  // Page-local vector strokes, in thousandths of page width/height.
  // Stored separately from the source PDF, including when a page canvas is recycled.
  const Ink = (() => {
    let key='', strokes=[], redo=[], active=false, tool='pen', draft=null;
    const bar=$('inkBar'), toggle=$('inkToggle');
    const ns='http://www.w3.org/2000/svg';
    const pageOf=el=>Number(el.closest('.pdf-page').dataset.page);
    const all=()=>document.querySelectorAll('.ink-layer');
    function path(svg,stroke) {
      const el=document.createElementNS(ns,'polyline');
      el.setAttribute('points',stroke.points.join(' '));
      el.setAttribute('stroke',stroke.color);el.setAttribute('stroke-width',stroke.width);
      el.setAttribute('stroke-linecap','round');el.setAttribute('stroke-linejoin','round');
      el.setAttribute('fill','none');el.setAttribute('opacity',stroke.alpha);
      svg.append(el);return el;
    }
    function draw(svg) {
      const n=pageOf(svg);
      svg.replaceChildren();
      for(const s of strokes) if(s.n===n)path(svg,s);
    }
    function save() {
      if (!quietSet(key,JSON.stringify(strokes))) toast(L('تعذّر حفظ الرسم. صدّر الصفحة كصورة.','Cannot save ink. Export the page as an image.'));
      $('inkUndo').disabled=!strokes.length;$('inkRedo').disabled=!redo.length;
    }
    function end(e) {
      if(!draft || (e && e.pointerId!==draft.id)) return;
      const s=draft.stroke;
      if(s.points.length===1)s.points.push([s.points[0][0]+0.2,s.points[0][1]]);
      strokes.push(s);redo=[];draft=null;save();
    }
    function point(e) {
      const r=draft.box;
      return [Math.min(1000,Math.max(0,Math.round((e.clientX-r.left)*10000/r.width)/10)),
        Math.min(1000,Math.max(0,Math.round((e.clientY-r.top)*10000/r.height)/10))];
    }
    function attach(wrap,n) {
      if (wrap.querySelector('.ink-layer'))return;
      const svg=document.createElementNS(ns,'svg');
      svg.setAttribute('viewBox','0 0 1000 1000');svg.setAttribute('preserveAspectRatio','none');
      svg.classList.add('ink-layer');wrap.append(svg);draw(svg);
      svg.onpointerdown=e=>{
        if (!active||draft||e.button!==0||!e.isPrimary)return;
        e.preventDefault();svg.setPointerCapture(e.pointerId);
        if (tool==='erase') {
          const index=[...svg.children].indexOf(e.target);
          if(index>=0) {
            const stroke=strokes.filter(s=>s.n===n)[index];
            if (stroke) {strokes.splice(strokes.indexOf(stroke),1);redo=[];save();draw(svg);}
          }
          return;
        }
        const stroke={n,color:$('inkColor').value,width:tool==='marker'?15:Number($('inkSize').value),alpha:tool==='marker'?.32:1,points:[]};
        draft={stroke,id:e.pointerId,box:svg.getBoundingClientRect()};
        stroke.points.push(point(e));draft.line=path(svg,stroke);
      };
      svg.onpointermove=e=>{
        if (!draft||e.pointerId!==draft.id)return;
        const p=point(e), prev=draft.stroke.points.at(-1);
        if(Math.abs(p[0]-prev[0])+Math.abs(p[1]-prev[1])<.7)return;
        draft.stroke.points.push(p);
        const pt=svg.createSVGPoint();pt.x=p[0];pt.y=p[1];draft.line.points.appendItem(pt);
      };
      svg.onpointerup=svg.onpointercancel=svg.onlostpointercapture=end;
    }
    function visible(on) {
      end(); active=on;bar.hidden=!on;toggle.classList.toggle('is-on',on);
      bodyEl.classList.toggle('ink-active',on);
      if (on) for (const [n,entry] of PDF._P.pages) if(entry.rendered)attach(entry.wrap,n);
    }
    function open(pdf) {
      key='ink:'+(pdf.fingerprints?.[0] || docKey(currentDoc()));redo=[];strokes=[];
      try {const s=JSON.parse(quietGet(key)||'[]');if(Array.isArray(s)) strokes=s.filter(x=>x && Array.isArray(x.points) && validColor(x.color));}catch(_){}
      $('inkUndo').disabled=!strokes.length;$('inkRedo').disabled=true;
      labelButton('inkToggle',L('الرسم على نسخة محلية','Draw locally'));
      labelButton('inkColor',L('لون القلم','Pen colour'));labelButton('inkSize',L('السماكة','Thickness'));
      for(const [id,ar,en] of [['inkPen','قلم','Pen'],['inkMark','تظليل','Marker'],['inkErase','ممحاة','Erase'],['inkUndo','تراجع','Undo'],['inkRedo','إعادة','Redo'],['inkDone','تم','Done']]) $(id).textContent=L(ar,en);
      toggle.hidden=false;
      bodyEl.dataset.pdfTone=quietGet('tone')||'original';
    }
    function step(forward) {
      end();
      const item=(forward?redo:strokes).pop();if(!item)return;
      (forward?strokes:redo).push(item);save();all().forEach(draw);
    }
    function burn(canvas,n) {
      const ctx=canvas.getContext('2d');ctx.save();
      ctx.scale(canvas.width/1000,canvas.height/1000);ctx.lineJoin='round';ctx.lineCap='round';
      for(const s of strokes) if(s.n===n) {
        ctx.beginPath();ctx.strokeStyle=s.color;ctx.globalAlpha=s.alpha;ctx.lineWidth=s.width;
        for(const [x,y] of s.points)ctx.lineTo(x,y);
        ctx.stroke();
      }
      ctx.restore();
    }
    toggle.onclick=()=>visible(!active);
    $('inkDone').onclick=()=>visible(false);
    $('inkUndo').onclick=()=>step(false);$('inkRedo').onclick=()=>step(true);
    for(const [id,mode] of [['inkPen','pen'],['inkMark','marker'],['inkErase','erase']]) $(id).onclick=()=>{
      tool=mode;
      bar.querySelectorAll('[data-tool]').forEach(b=>b.classList.toggle('is-on',b.id===id));
    };
    document.addEventListener('keydown',e=>{
      if(!active)return;
      if (e.key==='Escape') {e.preventDefault();visible(false);}
      if ((e.ctrlKey||e.metaKey) && ['z','y'].includes(e.key.toLowerCase())) {
        e.preventDefault();step(e.shiftKey||e.key.toLowerCase()==='y');
      }
    });
    $('pdfTone').onclick=()=>{
      const box=panel(L('خلفية صفحات الكتاب','Page colours'),true);
      for(const [key,ar,en] of [['original','الأصلية','Original'],['warm','دافئة','Warm'],['night','ليلية','Night']]) {
        box.append(action(L(ar,en),()=>{bodyEl.dataset.pdfTone=key;quietSet('tone',key);box.close();}));
      }
      box.showModal();
    };
    return {open,close(){visible(false);toggle.hidden=true;strokes=[];redo=[];},end,burn,
      page(wrap,n){if(active||strokes.some(s=>s.n===n))attach(wrap,n);}};
  })();

