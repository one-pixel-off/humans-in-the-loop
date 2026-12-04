import * as THREE from 'three';
export function mountPaperStar(host:HTMLElement){
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(96,96);renderer.setClearColor(0,0);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;host.append(renderer.domElement);
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(33,1,.1,20);camera.position.set(0,0,4.7);
  const room=new THREE.Scene();room.background=new THREE.Color(0x343841);
  for(const [color,x,y,z,w,h] of [[0xffffff,-3,3,3,4,6],[0xff1235,3,0,2,2,5],[0xffffff,0,4,-2,5,2]]){
    const card=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(color===0xff1235?3.4:2.2),side:THREE.DoubleSide}));card.position.set(x,y,z);card.lookAt(0,0,0);room.add(card);
  }
  const generator=new THREE.PMREMGenerator(renderer);scene.environment=generator.fromScene(room,.03).texture;generator.dispose();
  room.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});
  class InfinityCurve extends THREE.Curve<THREE.Vector3>{
    constructor(){super();}
    getPoint(t:number,target=new THREE.Vector3()){
      const angle=t*Math.PI*2,s=Math.sin(angle),c=Math.cos(angle),d=1+c*c;
      // Separated over/under crossing gives the loop a real sculptural depth.
      return target.set(1.12*s/d,1.12*Math.SQRT2*s*c/d,.16*c);
    }
  }
  const geometry=new THREE.TubeGeometry(new InfinityCurve(),240,.095,20,true);
  const star=new THREE.Mesh(geometry,new THREE.MeshPhysicalMaterial({color:0x525761,metalness:1,roughness:.19,clearcoat:1,clearcoatRoughness:.14,envMapIntensity:1.35}));scene.add(star);
  const glowCanvas=document.createElement('canvas');glowCanvas.width=glowCanvas.height=128;
  const glow=glowCanvas.getContext('2d')!,gradient=glow.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(255,16,48,.42)');gradient.addColorStop(.35,'rgba(255,16,48,.18)');gradient.addColorStop(1,'rgba(255,16,48,0)');glow.fillStyle=gradient;glow.fillRect(0,0,128,128);
  const halo=new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(glowCanvas),transparent:true,depthWrite:false,opacity:.6}));halo.position.set(.48,-.06,-.3);halo.scale.set(2.1,1.5,1);scene.add(halo);
  const light=new THREE.DirectionalLight(0xffffff,1.8);light.position.set(-2,3,4);scene.add(light);
  const red=new THREE.PointLight(0xff1235,12);red.position.set(2,-1,2);scene.add(red);
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');let visible=false,frame=0,time=0,last=0,x=0,y=0,tx=0,ty=0;
  window.addEventListener('pointermove',e=>{const r=host.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/r.width,dy=(e.clientY-r.top-r.height/2)/r.height;const inside=visible&&Math.abs(dx)<1&&Math.abs(dy)<1&&e.pointerType!=='touch';tx=inside?dx*.55:0;ty=inside?dy*.4:0;},{passive:true});
  const reset=()=>{tx=ty=0;};window.addEventListener('blur',reset);document.documentElement.addEventListener('pointerleave',reset);
  const draw=(now:number)=>{frame=0;if(!visible||document.hidden){last=0;return;}const dt=last?Math.min(.05,(now-last)/1000):0;last=now;if(!reduced.matches)time+=dt;
    const a=1-Math.exp(-dt*6);x+=(tx-x)*a;y+=(ty-y)*a;
    star.rotation.set( .28+Math.sin(time*.7)*.20+(reduced.matches?0:y),-.3+Math.sin(time*.55)*.30+(reduced.matches?0:x),-.12+Math.sin(time*.65)*.10);
    star.position.y=Math.sin(time*.9)*.065;renderer.render(scene,camera);if(!reduced.matches)frame=requestAnimationFrame(draw);
  };
  const wake=()=>{if(visible&&!frame)frame=requestAnimationFrame(draw);};
  new IntersectionObserver(([e])=>{visible=e.isIntersecting;wake();}).observe(host);document.addEventListener('visibilitychange',wake);reduced.addEventListener('change',wake);
}
