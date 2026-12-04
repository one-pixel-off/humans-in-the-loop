import * as THREE from 'three';

/** Polished spinning top: slow on contact, tip sideways, then recover its balance. */
export function createSpinningTop(rig:THREE.Group){
  const rotor=new THREE.Group();rig.add(rotor);
  const profile=new THREE.CatmullRomCurve3([
    [0,-.83],[.022,-.78],[.11,-.66],[.28,-.45],[.58,-.27],
    [.86,-.12],[.91,-.05],[.86,.025],[.64,.11],[.37,.24],
    [.20,.43],[.115,.69],[.085,.98],[.07,1.08],[0,1.11]
  ].map(([r,y])=>new THREE.Vector3(r,y,0)));
  const points=profile.getPoints(100).map(v=>new THREE.Vector2(Math.max(0,v.x),v.y));
  const geometry=new THREE.LatheGeometry(points,160);
  // True surface of revolution: a circular silhouette at every angle.
  const vertices=geometry.attributes.position;
  geometry.computeVertexNormals();
  const metal=new THREE.MeshPhysicalMaterial({color:0x777981,metalness:1,roughness:.19,clearcoat:1,clearcoatRoughness:.16,envMapIntensity:1.12});
  rotor.add(new THREE.Mesh(geometry,metal));
  const edge=new THREE.Mesh(new THREE.TorusGeometry(.9,.007,12,160),new THREE.MeshStandardMaterial({color:0x913e4a,metalness:1,roughness:.25,emissive:0xb7102c,emissiveIntensity:.22}));
  edge.rotation.x=Math.PI/2;edge.position.y=-.05;rotor.add(edge);
  const ray=new THREE.Raycaster(),sphere=new THREE.Sphere(new THREE.Vector3(),1.02),intersection=new THREE.Vector3();
  // Contact height is derived from the actual rotated surface on every frame.
  const floorY=-.9,tipY=-.83;
  // The first body contact determines the maximum physically supported tilt.
  const support=points.filter(p=>p.x>1e-5).reduce((a,b)=>
    (b.y-tipY)/b.x<(a.y-tipY)/a.x?b:a);
  const restAngle=Math.atan2(support.y-tipY,support.x);
  const leanDirection=new THREE.Vector3(-.88,0,-.475).normalize();
  const leanAxis=new THREE.Vector3(leanDirection.z,0,-leanDirection.x);
  const restRotation=new THREE.Quaternion().setFromAxisAngle(leanAxis,restAngle);
  const idleRotation=new THREE.Quaternion(),idleEuler=new THREE.Euler();
  const tip=new THREE.Vector3(0,tipY,0),supportWorld=new THREE.Vector3();
  const floorCanvas=document.createElement('canvas');floorCanvas.width=floorCanvas.height=256;
  const floorCtx=floorCanvas.getContext('2d')!;
  const fade=floorCtx.createRadialGradient(128,128,12,128,128,126);
  fade.addColorStop(0,'white');fade.addColorStop(.35,'#c0c0c0');fade.addColorStop(.7,'#424242');fade.addColorStop(1,'black');
  floorCtx.fillStyle=fade;floorCtx.fillRect(0,0,256,256);
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(3.25,3.25),new THREE.MeshPhysicalMaterial({
    color:0x77737a,metalness:.85,roughness:.34,clearcoat:.4,
    emissive:0x782b30,emissiveIntensity:.17,envMapIntensity:.65,
    alphaMap:new THREE.CanvasTexture(floorCanvas),transparent:true,opacity:.68,depthWrite:false
  }));
  floor.rotation.x=-Math.PI/2;floor.position.y=floorY;rig.parent!.add(floor);
  const shadowCanvas=document.createElement('canvas');shadowCanvas.width=shadowCanvas.height=128;
  const ctx=shadowCanvas.getContext('2d')!,gradient=ctx.createRadialGradient(64,64,5,64,64,64);
  gradient.addColorStop(0,'rgba(0,0,0,.38)');gradient.addColorStop(.45,'rgba(0,0,0,.16)');gradient.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,128,128);
  const shadow=new THREE.Mesh(new THREE.PlaneGeometry(.8,.8),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false}));
  shadow.rotation.x=-Math.PI/2;shadow.position.y=floorY+.002;rig.parent!.add(shadow);
  const bodyShadow=shadow.clone();bodyShadow.material=(shadow.material as THREE.MeshBasicMaterial).clone();rig.parent!.add(bodyShadow);
  let spin=0,speed=2.8,fall=0,fallVelocity=0;
  return {update(time:number,dt:number,pointer:THREE.Vector2|null,camera:THREE.Camera){
    let hovered=false;
    if(pointer){ray.setFromCamera(pointer,camera);hovered=ray.ray.intersectSphere(sphere,intersection)!==null;}

    speed+=((hovered?.06:2.8)-speed)*(1-Math.exp(-dt*(hovered?3.6:2.2)));

    // Damped angular spring gives one small rebound, rather than a floating flip.
    const steps=Math.max(1,Math.ceil(dt/.008)),h=dt/steps;
    for(let i=0;i<steps;i++){
      fallVelocity+=((hovered?1:0)-fall)*30*h-fallVelocity*8*h;
      fall+=fallVelocity*h;
      if(fall>1){fall=1;fallVelocity=Math.abs(fallVelocity)>.04?-fallVelocity*.18:0;}
      if(fall<0){fall=0;fallVelocity=0;}
    }

    spin+=speed*dt;rotor.rotation.y=spin;
    idleEuler.set(.04+Math.sin(time*2.0)*.16,0,Math.cos(time*1.8)*.18);
    idleRotation.setFromEuler(idleEuler);
    rig.quaternion.copy(idleRotation).slerp(restRotation,fall);
    // Pivot around the bottom tip for the entire motion, including the rebound.
    tip.set(0,tipY,0).applyQuaternion(rig.quaternion);
    rig.position.set(-tip.x,floorY-tip.y,-tip.z);
    shadow.position.set(0,floorY+.002,0);shadow.scale.setScalar(.65);
    supportWorld.set(leanDirection.x*support.x,support.y,leanDirection.z*support.x)
      .applyQuaternion(rig.quaternion).add(rig.position);
    bodyShadow.position.set(supportWorld.x,floorY+.002,supportWorld.z);
    bodyShadow.scale.setScalar(.85);
    (bodyShadow.material as THREE.MeshBasicMaterial).opacity=Math.pow(fall,4);

  }};
}
