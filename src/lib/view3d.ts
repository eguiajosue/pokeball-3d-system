import * as THREE from "three"
import {OrbitControls} from "three/addons/controls/OrbitControls.js"
import type {Project} from "./model3mf"

export function showProject(host:HTMLDivElement,{parts,items}:Project){
  const scene=new THREE.Scene()
  const root=new THREE.Group()
  const meshes=new Map<string,THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>>()
  function add(parent:THREE.Group,ref:Project["items"][number]){
    const part=parts.get(ref.key)!
    const group=new THREE.Group()
    if(ref.transform){
      const m=ref.transform
      group.matrix.set(m[0],m[3],m[6],m[9],m[1],m[4],m[7],m[10],m[2],m[5],m[8],m[11],0,0,0,1)
      group.matrixAutoUpdate=false
    }
    if(part.positions&&part.indices){
      let mesh=meshes.get(ref.key)
      if(!mesh){
        const geometry=new THREE.BufferGeometry()
        geometry.setAttribute("position",new THREE.BufferAttribute(part.positions,3))
        geometry.setIndex(new THREE.BufferAttribute(part.indices,1))
        const material=new THREE.MeshStandardMaterial({color:part.color??0xbad6f9,flatShading:true,side:THREE.DoubleSide})
        mesh=new THREE.Mesh(geometry,material)
        meshes.set(ref.key,mesh)
      }
      group.add(mesh.clone())
    }
    for(const child of part.children)add(group,child)
    parent.add(group)
  }
  for(const item of items)add(root,item)
  root.rotation.x=-Math.PI/2
  const sphere=new THREE.Box3().setFromObject(root).getBoundingSphere(new THREE.Sphere())
  if(!Number.isFinite(sphere.radius)||sphere.radius<=0)throw Error("Empty bounds")
  root.scale.setScalar(1/sphere.radius)
  root.position.copy(sphere.center).multiplyScalar(-1/sphere.radius)
  scene.add(root,new THREE.HemisphereLight(0xffffff,0x8899bb,1.8))
  const key=new THREE.DirectionalLight(0xffffff,2.4)
  key.position.set(4,6,3)
  scene.add(key)
  const renderer=new THREE.WebGLRenderer({alpha:true,antialias:true})
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  host.append(renderer.domElement)
  const camera=new THREE.PerspectiveCamera(40,1,0.01,100)
  const controls=new OrbitControls(camera,renderer.domElement)
  controls.minDistance=.15
  controls.maxDistance=24
  const draw=()=>renderer.render(scene,camera)
  function reset(){
    const angle=THREE.MathUtils.degToRad(camera.fov/2)
    const distance=1.06/Math.sin(Math.atan(Math.tan(angle)*Math.min(camera.aspect,1)))
    controls.target.set(0,0,0)
    camera.position.set(1,.7,1.6).setLength(distance)
    controls.update()
    draw()
  }
  function resize(){
    const {clientWidth:w,clientHeight:h}=host
    if(!w||!h)return
    renderer.setSize(w,h)
    camera.aspect=w/h
    camera.updateProjectionMatrix()
    reset()
  }
  const observer=new ResizeObserver(resize)
  observer.observe(host)
  controls.addEventListener("change",draw)
  resize()
  return {reset,dispose(){
    observer.disconnect()
    controls.dispose()
    for(const mesh of meshes.values()){mesh.geometry.dispose();mesh.material.dispose()}
    renderer.dispose()
    renderer.forceContextLoss()
    renderer.domElement.remove()
  }}
}
