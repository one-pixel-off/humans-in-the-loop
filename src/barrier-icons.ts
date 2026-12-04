import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

export function mountBarrierIcons(){
  document.querySelectorAll<HTMLElement>('[data-metal-icon]').forEach(host=>{
    const kind=host.dataset.metalIcon!,accent=0xff1738;
    const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(76,76);renderer.setClearColor(0,0);renderer.toneMapping=THREE.ACESFilmicToneMapping;
    const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(34,1,.1,20);camera.position.set(0,0,3.55);
    const studio=new THREE.Scene();studio.background=new THREE.Color(0x454952);
    for(const [color,strength,x,y,z,w,h] of [[0xffffff,3,-3,3,3,4,6],[accent,3.2,3,-1,2,1.6,5],[0xf4f6ff,2.5,0,4,-2,5,2],[0xffffff,.8,2,1,5,1.2,5]]){
      const card=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(strength),side:THREE.DoubleSide}));card.position.set(x,y,z);card.lookAt(0,0,0);studio.add(card);
    }
    const pmrem=new THREE.PMREMGenerator(renderer);scene.environment=pmrem.fromScene(studio,.03).texture;pmrem.dispose();
    studio.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});
    const metal=new THREE.MeshPhysicalMaterial({color:0x656874,metalness:1,roughness:.21,clearcoat:1,clearcoatRoughness:.18,envMapIntensity:1.16});
    const tinted=new THREE.MeshPhysicalMaterial({color:new THREE.Color(accent).lerp(new THREE.Color(0xffffff),.12),metalness:.75,roughness:.24,clearcoat:1,emissive:accent,emissiveIntensity:.08});
    const rig=new THREE.Group();scene.add(rig);const pieces:THREE.Mesh[]=[];
    let needle:THREE.Group|null=null,orb:THREE.Mesh|null=null;
    if(kind==='agility'){
      for(let i=0;i<3;i++){
        const material=metal.clone();material.color.setHex([0x4f545e,0x747782,0x5e636e][i]);
        const plate=new THREE.Mesh(new RoundedBoxGeometry(1.13,.13,1.13,5,.06),material);plate.position.y=(i-1)*.28;rig.add(plate);pieces.push(plate);
        if(i===1){const stripe=new THREE.Mesh(new RoundedBoxGeometry(1.135,.022,1.135,4,.055),tinted);stripe.position.y=-.025;plate.add(stripe);}
      }
    }else if(kind==='roi'){
      const ring=new THREE.Mesh(new THREE.TorusGeometry(.64,.14,32,112),metal);rig.add(ring);
      const arc=new THREE.Mesh(new THREE.TorusGeometry(.505,.018,16,96),tinted);arc.position.z=.035;rig.add(arc);
      orb=new THREE.Mesh(new THREE.SphereGeometry(.12,24,16),metal);rig.add(orb);
    }else{
      rig.add(new THREE.Mesh(new THREE.TorusGeometry(.67,.065,24,112),metal));
      const faceMaterial=metal.clone();faceMaterial.color.setHex(0x777b86);faceMaterial.roughness=.38;faceMaterial.metalness=.9;
      const face=new THREE.Mesh(new THREE.CylinderGeometry(.61,.64,.095,96),faceMaterial);face.rotation.x=Math.PI/2;face.position.z=-.04;rig.add(face);
      const tickMaterial=new THREE.MeshStandardMaterial({color:0xe6e3df,metalness:.5,roughness:.4});
      for(let i=0;i<4;i++){const tick=new THREE.Mesh(new RoundedBoxGeometry(.025,.075,.02,2,.009),tickMaterial);const a=i*Math.PI/2;tick.position.set(Math.sin(a)*.53,Math.cos(a)*.53,.024);tick.rotation.z=-a;rig.add(tick);}
      needle=new THREE.Group();rig.add(needle);
      const pointerMaterial=tinted.clone();pointerMaterial.color.setHex(0xff2342);pointerMaterial.emissive.setHex(0xff1230);pointerMaterial.emissiveIntensity=.28;
      const pointer=new THREE.Mesh(new THREE.OctahedronGeometry(1),pointerMaterial);pointer.scale.set(.145,.43,.075);pointer.position.z=.08;needle.add(pointer);
      const hub=new THREE.Mesh(new THREE.SphereGeometry(.055,20,12),metal);hub.position.z=.16;rig.add(hub);
    }
    const key=new THREE.DirectionalLight(0xffffff,.8);key.position.set(-2,3,4);scene.add(key);
    const rim=new THREE.PointLight(accent,4);rim.position.set(2,-1,2);scene.add(rim);
    const reduced=matchMedia('(prefers-reduced-motion:reduce)');let visible=false,frame=0,last=0,time=0,hover=0,target=0,x=0,y=0,tx=0,ty=0;
    window.addEventListener('pointermove',e=>{const r=host.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/r.width,dy=(e.clientY-r.top-r.height/2)/r.height;const inside=visible&&Math.abs(dx)<.7&&Math.abs(dy)<.7&&e.pointerType!=='touch'&&!reduced.matches;target=inside?1:0;tx=inside?dx*.7:0;ty=inside?dy*.5:0;},{passive:true});
    const reset=()=>{target=tx=ty=0;};window.addEventListener('blur',reset);document.documentElement.addEventListener('pointerleave',reset);
    const draw=(now:number)=>{frame=0;if(!visible||document.hidden){last=0;return;}const dt=last?Math.min(.05,(now-last)/1000):0;last=now;if(!reduced.matches)time+=dt;
      const smooth=1-Math.exp(-dt*7);hover+=(target-hover)*smooth;x+=(tx-x)*smooth;y+=(ty-y)*smooth;
      host.style.setProperty('--metal-halo',String(.75+hover*.25));
      rig.position.y=Math.sin(time*1.05)*(.075+hover*.045)+hover*.045;
      if(kind==='agility'){
        rig.rotation.set(.38+Math.sin(time*.8)*.17+y,-.55+Math.sin(time*.65)*.32+x,-.08+Math.sin(time*.58)*.09);
        pieces.forEach((p,i)=>{p.position.y=(i-1)*(.28+hover*.085);p.rotation.y=Math.sin(time*.7+i*.8)*(.10+hover*.09);});
      }else{
        rig.rotation.set(.13+Math.sin(time*.85)*.23+y,-.3+Math.sin(time*.68)*.38+x,-.13+Math.sin(time*.72)*.14);
        if(orb){const a=time*.75;orb.position.set(Math.cos(a)*.42,Math.sin(a)*.42,.1);}
        if(needle)needle.rotation.z=.4+Math.sin(time*.8)*.38+x*.8+hover*.2;
      }
      renderer.render(scene,camera);host.classList.add('has-metal-icon');if(!reduced.matches)frame=requestAnimationFrame(draw);
    };
    // Preserve the original SVG as a fallback until the first successful render.
    host.append(renderer.domElement);
    const wake=()=>{if(visible&&!frame)frame=requestAnimationFrame(draw);};
    new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();}).observe(host);
    document.addEventListener('visibilitychange',wake);reduced.addEventListener('change',wake);
  });
}
