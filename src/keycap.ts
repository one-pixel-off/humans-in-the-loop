import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Four independently sprung keys, with stable picking volumes above the bases. */
export function createKeycap(rig:THREE.Group) {
  const shell=new THREE.MeshPhysicalMaterial({color:0x62656c,metalness:1,roughness:.28,clearcoat:1,clearcoatRoughness:.23,envMapIntensity:1.12});
  const dark=new THREE.MeshPhysicalMaterial({color:0x282d32,metalness:1,roughness:.31,clearcoat:.7});
  const accent=new THREE.MeshStandardMaterial({color:0x344f48,metalness:1,roughness:.3,emissive:0x164a3e,emissiveIntensity:.025});
  const geometry=new RoundedBoxGeometry(.8,.4,.8,8,.095);
  const pos=geometry.attributes.position;
  for(let i=0;i<pos.count;i++){
    const y=pos.getY(i),scale=1-.1*(y+.2)/.4;
    pos.setXYZ(i,pos.getX(i)*scale,y,pos.getZ(i)*scale);
  }
  geometry.computeVertexNormals();
  const caps:THREE.Group[]=[],pickers:THREE.Mesh[]=[],press=[0,0,0,0];
  const labels=['H','I','L','∞'];
  const shades=[0x51545c,0x777a80,0x62676c,0x444b50];
  for(let i=0;i<4;i++){
    const cell=new THREE.Group();cell.position.set((i%2-.5)*.91,0,(Math.floor(i/2)-.5)*.91);rig.add(cell);
    const base=new THREE.Mesh(new RoundedBoxGeometry(.8,.14,.8,5,.075),dark);base.position.y=-.16;cell.add(base);
    const seam=new THREE.Mesh(new RoundedBoxGeometry(.75,.018,.75,4,.06),accent);seam.position.y=-.081;cell.add(seam);
    const stem=new THREE.Mesh(new RoundedBoxGeometry(.22,.18,.22,3,.035),dark);stem.position.y=-.005;cell.add(stem);
    const cap=new THREE.Group();cap.position.y=.26;cell.add(cap);caps.push(cap);
    const material=shell.clone();material.color.setHex(shades[i]);
    material.roughness=[.27,.3,.28,.25][i];
    cap.add(new THREE.Mesh(geometry,material));
    const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d')!;ctx.fillStyle='#e2e5e4';ctx.textAlign='center';ctx.textBaseline='middle';
    if(i===3){
      // A centred, level infinity loop, independent of the font glyph's slant.
      ctx.strokeStyle='#e2e5e4';ctx.lineWidth=10;ctx.lineCap='round';ctx.beginPath();
      for(let j=0;j<=160;j++){
        const t=j/160*Math.PI*2,x=128+82*Math.cos(t),y=128+38*Math.sin(2*t);
        if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
      }
      ctx.closePath();ctx.stroke();
    }else{ctx.font='500 145px Arial, sans-serif';ctx.fillText(labels[i],128,137);}
    const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
    const legend=new THREE.Mesh(new THREE.PlaneGeometry(.37,.37),new THREE.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false}));
    legend.rotation.x=-Math.PI/2;legend.position.y=.202;cap.add(legend);
    // Fixed volumes avoid hover flicker as a pressed cap moves away from the cursor.
    const proxy=new THREE.Mesh(new THREE.BoxGeometry(.8,.6,.8));proxy.position.y=.17;proxy.visible=false;proxy.userData.keyIndex=i;cell.add(proxy);pickers.push(proxy);
  }
  const raycaster=new THREE.Raycaster();
  let hovered=-1;
  return {update(time:number,tilt:{x:number,y:number},dt:number,pointer:THREE.Vector2|null,camera:THREE.Camera){
    rig.position.y=Math.sin(time*.85)*.045;
    rig.rotation.set(.55+Math.sin(time*.6)*.065+tilt.y*.32,-.52+Math.sin(time*.45)*.07+tilt.x*.32,-.06+Math.sin(time*.55)*.035);
    rig.updateWorldMatrix(true,true);
    hovered=-1;
    if(pointer){
      raycaster.setFromCamera(pointer,camera);
      const hit=raycaster.intersectObjects(pickers,false)[0];
      if(hit)hovered=hit.object.userData.keyIndex;
    }
    const sequence=[0,1,3,2],slot=Math.floor(time/.85)%4,phase=(time%.85)/.85;
    for(let i=0;i<4;i++){
      const tap=hovered<0&&i===sequence[slot]?Math.exp(-Math.pow((phase-.42)/.19,2))*.085:0;
      const target=hovered===i?.14:tap;
      press[i]+=(target-press[i])*(1-Math.exp(-dt*(target>press[i]?16:10)));
      caps[i].position.y=.26-press[i];
    }
  }};
}
