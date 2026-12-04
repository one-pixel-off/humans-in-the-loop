import * as THREE from 'three';
import {createKeycap} from './keycap';
import {createSpinningTop} from './spinning-top';


// A single smoky optical ring moves through the specimen; the highlight is
// evaluated at that same height in the specimen shader, not a screen overlay.
export function mountScanner(host: HTMLElement, kind: 'scanner' | 'keycap' | 'top' = 'scanner') {
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.setClearColor(0,0);
  renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
  host.append(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(35,1,.1,30);
  camera.position.set(0,1.3,5.8);camera.lookAt(0,0,0);
  // Large studio cards produce flowing reflections, rather than tiny chrome hotspots.
  const room=new THREE.Scene();room.background=new THREE.Color(0x454a55);
  const card=(color:number,intensity:number,w:number,h:number,x:number,y:number,z:number)=>{
    const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(intensity),side:THREE.DoubleSide}));
    m.position.set(x,y,z);m.lookAt(0,0,0);room.add(m);
  };
  card(0xf4f1ed,4.0,5,8,-4,3,4);
  card(0xc1c9d3,1.8,7,3,2,6,-1);
  card(kind==='keycap'?0x83c5b5:kind==='top'?0xff546a:0xffa975,kind==='keycap'?1.6:2.8,kind==='keycap'?1.7:3,7,4,0,1);
  card(kind==='keycap'?0x368d79:kind==='top'?0xc51639:0xff8848,kind==='keycap'?.85:2.4,6,2,-2,-3,-2);
  if(kind==='top'){
    card(0xffa269,2.7,1.8,5,-3,.5,2);
    card(0xf2f5ff,3.8,.65,6,1,2,4);
  }
  const pmrem=new THREE.PMREMGenerator(renderer);
  const environment=pmrem.fromScene(room,.03);scene.environment=environment.texture;room.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});pmrem.dispose();
  const rig=new THREE.Group();rig.rotation.z=-.12;scene.add(rig);
  const smoky=new THREE.MeshPhysicalMaterial({color:0x777980,metalness:1,roughness:.32,transmission:0,thickness:.4,ior:1.48,clearcoat:1,clearcoatRoughness:.24,envMapIntensity:1.125,attenuationColor:0x625260,attenuationDistance:1.8});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(1.08,.075,48,192),smoky);ring.rotation.x=Math.PI/2;rig.add(ring);
  const innerRim=new THREE.Mesh(new THREE.TorusGeometry(1.006,.004,10,160),new THREE.MeshBasicMaterial({color:0xffbe86,transparent:true,opacity:.45}));innerRim.rotation.x=Math.PI/2;rig.add(innerRim);

  // Smooth inflated four-point star, modelled as a closed surface.
  const segments=128, rows=64, positions:number[]=[], indices:number[]=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=segments;i++){
    const a=i/segments*Math.PI*2,p=j/rows*Math.PI;
    positions.push(.85*Math.pow(Math.cos(a),3)*Math.sin(p),.85*Math.pow(Math.sin(a),3)*Math.sin(p),.16*Math.cos(p));
  }
  for(let j=0;j<rows;j++)for(let i=0;i<segments;i++){
    const a=j*(segments+1)+i,b=a+segments+1;indices.push(a,b,a+1,b,b+1,a+1);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
  const scanY={value:0};
  const scanNormal={value:new THREE.Vector3(0,1,0)};
  const specimenTransform={value:new THREE.Matrix4()};
  const starMaterial=new THREE.MeshPhysicalMaterial({color:0x8b8c91,metalness:1,roughness:.3,transmission:0,thickness:.5,ior:1.46,clearcoat:1,clearcoatRoughness:.23,envMapIntensity:1.12});
  starMaterial.onBeforeCompile=shader=>{
    shader.uniforms.scanY=scanY;shader.uniforms.scanNormal=scanNormal;shader.uniforms.specimenTransform=specimenTransform;
    shader.vertexShader='uniform mat4 specimenTransform;\nvarying vec3 specimenPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nspecimenPosition=(specimenTransform*vec4(position,1.0)).xyz;');
    shader.fragmentShader='uniform vec3 scanNormal;\nuniform float scanY;\nvarying vec3 specimenPosition;\n'+shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      float slice=exp(-pow((dot(specimenPosition,scanNormal)-scanY)*65.0,2.0));
      float wake=exp(-pow((dot(specimenPosition,scanNormal)-scanY)*12.0,2.0));
      totalEmissiveRadiance += vec3(1.0,.52,.21)*slice*1.5+vec3(.6,.16,.025)*wake*.3;`);
  };
  const star=new THREE.Mesh(geometry,starMaterial);rig.add(star);
  const beam=new THREE.Mesh(new THREE.CircleGeometry(.94,96),new THREE.MeshBasicMaterial({color:0xffac65,opacity:.035,transparent:true,side:THREE.DoubleSide,depthWrite:false}));beam.rotation.x=-Math.PI/2;rig.add(beam);
  const scanGroup=new THREE.Group();rig.add(scanGroup);scanGroup.add(ring,innerRim,beam);
  let keycap:ReturnType<typeof createKeycap>|null=null;
  if(kind==='keycap'){rig.clear();keycap=createKeycap(rig);}
  let top:ReturnType<typeof createSpinningTop>|null=null;
  if(kind==='top'){rig.clear();top=createSpinningTop(rig);}
  const key=new THREE.DirectionalLight(0xfff5ef,.6);key.position.set(-3,4,4);scene.add(key);
  const rim=new THREE.PointLight(kind==='keycap'?0x54b39c:kind==='top'?0xff2349:0xff873c,kind==='keycap'?2:4,10);rim.position.set(2,-.5,1);scene.add(rim);
  const fill=new THREE.DirectionalLight(0xc1d2de,.8);fill.position.set(-2,0,-3);scene.add(fill);
  const resize=()=>{const {width,height}=host.getBoundingClientRect();renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();};new ResizeObserver(resize).observe(host);resize();
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');let visible=false,frame=0,elapsed=0,last=0;
  const enabled=()=>visible&&!document.hidden&&(host.closest('.step')!.classList.contains('is-active')||!document.documentElement.classList.contains('is-pinned'));
  const pointer={x:0,y:0},tilt={x:0,y:0};let hoverTarget=0,hover=0;
  let mouse:THREE.Vector2|null=null;
  // Listen passively on the window: the decorative canvas does not intercept scrolling.
  window.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch'||reduced.matches||!enabled()){pointer.x=pointer.y=0;hoverTarget=0;mouse=null;return;}
    const r=host.getBoundingClientRect();
    const x=(event.clientX-r.left)/r.width*2-1,y=(event.clientY-r.top)/r.height*2-1;
    const inside=x*x+y*y<.85*.85;
    hoverTarget=inside?1:0;
    mouse=inside?new THREE.Vector2(x,-y):null;
    pointer.x=inside?-x*1.25:0;pointer.y=inside?y*.85:0;
  },{passive:true});
  const resetPointer=()=>{pointer.x=pointer.y=0;hoverTarget=0;mouse=null;};
  document.documentElement.addEventListener('pointerleave',resetPointer);
  window.addEventListener('blur',resetPointer);
  const draw=(now:number)=>{frame=0;if(!enabled()){last=0;return;}const dt=last?Math.min((now-last)/1000,.05):0;last=now;if(!reduced.matches)elapsed+=dt;
    const blend=1-Math.exp(-dt*8);
    tilt.x+=(pointer.x-tilt.x)*blend;tilt.y+=(pointer.y-tilt.y)*blend;
    hover+=(hoverTarget-hover)*blend;
    if(top){top.update(elapsed,dt,mouse,camera);}else if(keycap){keycap.update(elapsed,tilt,dt,mouse,camera);}else{
    scanGroup.position.y=Math.cos(elapsed*.65)*.84;
    // Opposing tilts keep the scan ring independent and make the depth readable.
    scanGroup.rotation.set(-tilt.y*.65,0,-tilt.x*.55);
    scanNormal.value.set(0,1,0).applyQuaternion(scanGroup.quaternion);
    scanY.value=scanNormal.value.dot(scanGroup.position);
    star.rotation.y=Math.sin(elapsed*.23)*.25+tilt.x;
    star.rotation.x=tilt.y;
    star.updateMatrix();specimenTransform.value.copy(star.matrix);
    }
    renderer.render(scene,camera);if(!reduced.matches)frame=requestAnimationFrame(draw);
  };
  const wake=()=>{if(enabled()&&!frame)frame=requestAnimationFrame(draw);};
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;wake();}).observe(host);
  new MutationObserver(wake).observe(host.closest('.step')!,{attributes:true,attributeFilter:['class']});
  document.addEventListener('visibilitychange',wake);reduced.addEventListener('change',wake);wake();
}
