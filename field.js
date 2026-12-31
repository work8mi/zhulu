// Render in world coordinates. Height is compressed for the oblique view.
function makeField(canvas){
  let ctx=canvas.getContext("2d"),{W,H,boxes}=Zhulu;
  let staticCanvas,staticReady=false;
  let w,h,z,cx,cy;
  const project=(x,y)=>({x:(x-cx)*z+w/2,y:(y-cy)*z*.69+h/2});
  function world(x,y){return {x:Math.round((x-w/2)/z+cx),y:Math.round((y-h/2)/(z*.69)+cy)};}
  function rect(x,y,a,b,color){ctx.fillStyle=color;ctx.fillRect(x,y,a,b);}
  function poly(pts,c,fill=true,width=1){
    ctx.beginPath();for(const [x,y] of pts)ctx.lineTo(x,y);
    ctx.lineWidth=width;
    if(fill){ctx.closePath();ctx.fillStyle=c;ctx.fill();}
    else{ctx.strokeStyle=c;ctx.stroke();}
  }
  function ring(x,y,r,c,fill=true,thick=2){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.lineWidth=thick;
    if(fill){ctx.fillStyle=c;ctx.fill();}else{ctx.strokeStyle=c;ctx.stroke();}
  }
  function text(t,x,y,c,size=13,bg=null){
    ctx.font="600 "+size+"px Microsoft YaHei,sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
    const a=ctx.measureText(t).width;
    if(bg)rect(x-a/2-6,y-size*.79,a+12,size*1.6,bg);
    ctx.fillStyle=c;ctx.fillText(t,x,y);
  }
  function flag(x,y,t){
    ctx.save();ctx.translate(x,y);ctx.scale(1,1/.69);
    rect(-2,-90,4,90,"#48463b");rect(2,-88,40,48,"#e1b357");
    poly([[2,-40],[42,-40],[42,-27],[22,-37],[2,-27]],"#e1b357");
    text(t,22,-63,"#423d2c",22);ctx.restore();
  }
  function ground(){
    rect(-200,-200,W+400,H+400,"#848a81");
    rect(0,0,W,H,"#bebfb5");
    rect(22,32,W-44,H-64,"#c9cbc2");
    rect(50,630,W-110,216,"#dad7c9");
    rect(1018,148,148,590,"#dad7c9");
    rect(1785,430,420,398,"#dad7c9");
    for(let x=-H;x<W;x+=100){
      poly([[x,0],[x+H,H]],"#54584b17",false,1.2);
      poly([[x+H,0],[x,H]],"#54584b17",false,1.2);
    }
    for(let x=20;x<W;x+=46)for(const y of [36,H-10]){
      rect(x-8,y-31,39,30,"#74776b");rect(x-8,y-37,39,12,"#9ea096");
    }
    for(let y=36;y<H;y+=40)for(const x of [8,W-21]){
      rect(x,y-31,15,36,"#7c8074");rect(x,y-31,15,11,"#999d90");
    }
    for(const [x,y,u,v] of boxes){
      const a=u-x,b=v-y,mid=(x+u)/2;
      poly([[x,v],[u,v],[u,y],[u+44,y+34],[u+44,v+44],[x+44,v+44]],"#36372e33");
      rect(x,y-22,a,b+22,"#747669");
      poly([[x,v-28],[mid,v-95],[u,v-28],[u,v],[x,v]],"#95988b");
      poly([[x-7,y-30],[mid,y-94],[mid,v-94],[x-7,v-30]],"#e4e2d7");
      poly([[u+7,y-30],[mid,y-94],[mid,v-94],[u+7,v-30]],"#b1b3a9");
      rect(mid-3,y-94,6,b,"#8b8b7d");rect(mid-19,v-39,38,39,"#57594f");
      for(let j=1;j<3;j++)poly([[x-4,y-30+b*j/3],[mid,y-94+b*j/3],[u+4,y-30+b*j/3]],"#777a6c70",false,2);
    }
    for(const [x,y] of [[395,605],[395,912],[981,312],[1850,534],[1850,930]])flag(x,y,"巾");
    for(const [x,y] of [[264,740],[835,740],[1220,740],[1730,740]]){
      for(let i=0;i<=1;i++)poly([[x+i*15,y-16],[x+10+i*15,y],[x+i*15,y+16]],"#9c9580",false,4);
    }
    for(const [x,y,t] of [[186,872,"营 门"],[629,940,"前 营"],[1060,145,"演武场 · 精英"],[1960,485,"中 军 帐"]]){
      ctx.save();ctx.translate(x,y);ctx.scale(1,1/.69);text(t,0,0,"#737669",16);ctx.restore();
    }
    ring(1040,415,28,"#5c7468",false,3);
    text("侧门",1040,415,"#354e40",15);
  }
  function ensureStatic(){
    if(staticReady)return;
    staticCanvas=document.createElement("canvas");
    staticCanvas.width=W;staticCanvas.height=H;
    const onscreen=ctx;
    ctx=staticCanvas.getContext("2d");
    ctx.setTransform(1,0,0,1,0,0);
    ground();
    ctx=onscreen;staticReady=true;
  }
  const arc=(x,y,r,angle,half,c,outline)=>{
    ctx.beginPath();ctx.moveTo(x,y);ctx.arc(x,y,r,angle-half,angle+half);ctx.closePath();
    ctx.fillStyle=c;ctx.fill();ctx.lineWidth=2.5;ctx.strokeStyle=outline;ctx.stroke();
  };
  function warning(e){
    const a=e.windup,col="#be371d",fill="rgba(220,65,30,"+(.13+.36*(1-a.left/a.total))+")";
    if(a.type==="circle"){ring(a.x,a.y,a.radius,fill);ring(a.x,a.y,a.radius,col,false,3);}
    else if(a.type==="arc")arc(e.x,e.y,a.radius,a.angle,Math.acos(.25),fill,col);
    else{
      ctx.save();ctx.translate(e.x,e.y);ctx.rotate(a.angle);
      if(a.type==="line"){
        rect(0,-a.radius,a.length,a.radius*2,fill);
        ctx.strokeStyle=col;ctx.lineWidth=3;ctx.strokeRect(0,-a.radius,a.length,a.radius*2);
      }else poly([[0,0],[460,0]],"#bf4f3b88",false,2);
      ctx.restore();
    }
  }
  function unit(o,p,focus){
    const r=p?21:o.r,elite=o.kind==="elite"||o.kind==="boss";
    const ink=p?"#144c49":"#493126",body=p?"#277771":elite?"#733c2c":"#7e6655";
    ctx.save();ctx.translate(o.x,o.y);
    ring(5,6,r+3,"#2b251f33");if(focus||p)ring(0,0,r+7,p?"#e8fff5":"#b0391c",false,3);
    if(p&&o.immune)ring(0,0,40,"#2eada4",false,4);
    if(p)arc(0,0,34,o.facing,.17,"#247772","#247772");
    ctx.scale(1,1/.69);
    ctx.save();ctx.scale(r/20,r/20);
    rect(-13,-12,10,13,ink);rect(3,-12,10,13,ink);
    rect(-16,-32,32,24,body);rect(-16,-32,8,24,ink);
    rect(-12,-23,28,3,p?"#eaf8e9":"#d2a859");
    rect(-11,-49,22,17,"#e6d4b7");rect(-11,-49,5,17,"#ad977c");
    rect(-13,-51,26,9,p?"#07443f":"#e4ab3f");rect(-13,-51,26,3,p?"#338b83":"#ffda89");
    if(p||elite)rect(-5,-57,10,6,body);
    if(o.kind==="archer")poly([[15,-39],[23,-20],[15,-3]],ink,false,3);
    else{poly([[16,-10],[22,-40]],"#424944",false,4);poly([[18,-24],[24,-45],[25,-23]],"#f4f3e6");}
    ctx.restore();ctx.restore();
    const at=project(o.x,o.y);ctx.save();ctx.setTransform(ctx.getTransform().a/z,0,0,ctx.getTransform().a/z,0,0);
    const y=at.y-3*r*z-8;
    if(!p){
      const len=elite?70:34;
      rect(at.x-len/2,y,len,5,"#503d31");rect(at.x-len/2,y,len*o.hp/o.maxHp,4,"#c64c35");
      if(elite||focus)text(o.name+" #"+o.id,at.x,y-14,"#fff5db",12,"#342a20de");
    }else text("我",at.x,y-3,"white",12,"#175a55");
    ctx.restore();
  }
  function render(s,focus,fx,shake){
    w=canvas.clientWidth;h=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio||1,2);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    ensureStatic();
    const p=s.player;
    z=Math.min(1.25,Math.max(.54,Math.min(w/1070,h/575)));
    cx=Math.max(w/(2*z)-35,Math.min(W-w/(2*z)+35,p.x));
    cy=Math.max(h/(1.38*z)-35,Math.min(H-h/(1.38*z)+35,p.y));
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.save();ctx.translate(w/2-cx*z+shake,h/2-cy*z*.69);ctx.scale(z,z*.69);
    ctx.drawImage(staticCanvas,0,0);
    if(p.path.length){
      ctx.setLineDash([7,8]);poly([p,...p.path].map(o=>[o.x,o.y]),"#1d6b61",false,2);ctx.setLineDash([]);
      const dest=p.path.at(-1);ring(dest.x,dest.y,13,"#1d6b61",false,3);
    }
    const enemies=s.enemies.filter(e=>e.hp>0);
    for(const e of enemies)if(e.windup)warning(e);
    for(const f of fx)if(f.type==="cast"||f.type==="swing"){
      if(f.skill==="quake")ring(f.x,f.y,f.range,"#fff9cc",false,7);
      else if(f.skill!=="fire")arc(f.x,f.y,f.range||112,f.angle,1.42,"#fffae577","#fffbdc");
    }
    for(const o of [...enemies,p].sort((a,b)=>a.y-b.y))unit(o,o===p,o.id===focus||o.id===p.target);
    for(const a of [...s.arrows,...s.shots]){
      const color=a.back?"#03756a":a.hits?"#d7670e":"#93211e";
      poly([[a.x,a.y],[a.x-Math.cos(a.angle)*35,a.y-Math.sin(a.angle)*35]],color,false,6);
      ring(a.x,a.y,7,color);ring(a.x,a.y,3,"#fffad3");
    }
    ctx.restore();
    for(const f of fx){
      const pt=project(f.x,f.y);
      if(f.type==="hit"||f.type==="hurt")text((f.crit?"暴击 ":"")+f.damage,pt.x+10,pt.y-45-f.age*.09,f.type==="hurt"?"#ffaf8c":f.crit?"#ffe07e":"#fff",f.crit?18:13,"#322e28bb");
      if(f.type==="loot"){
        const c={legend:"#ff9b38",blue:"#6dd2ff",rare:"#ffe577",white:"#fff"}[f.quality];
        rect(pt.x-2,pt.y-55,4,52,c);text(f.quality==="legend"?"回锋":Zhulu.names[f.quality],pt.x,pt.y-65,c,13,"#363125");
      }
    }
    // Small camp plan. Dots use the same world coordinates as the canvas.
    const mw=Math.min(198,w*.32),mh=mw*H/W*.75,x=w-mw-15,y=h-mh-16;
    rect(x,y,mw,mh,"#272e27e5");
    for(const b of boxes)rect(x+b[0]/W*mw,y+b[1]/H*mh,(b[2]-b[0])/W*mw,(b[3]-b[1])/H*mh,"#788072");
    for(const o of enemies){
      const a=x+o.x/W*mw,b=y+o.y/H*mh;
      if(o.kind==="elite"||o.kind==="boss")text(o.kind==="elite"?"精":"将",a,b,"#ffce75",12);
      else ring(a,b,1.7,"#cb937a");
    }
    ring(x+p.x/W*mw,y+p.y/H*mh,4.5,"#6df2cd");
  }
  function pick(s,x,y){
    return s.enemies.filter(e=>e.hp>0).sort((a,b)=>b.y-a.y).find(e=>{
      const pt=project(e.x,e.y);return Math.abs(x-pt.x)<Math.max(14,e.r*z*1.1)&&y>pt.y-e.r*z*3.1&&y<pt.y+e.r*z*.54;
    });
  }
  return {render,pick,project,world};
}
