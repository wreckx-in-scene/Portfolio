"""Build an original, clean-shaven stylized mascot as a self-contained GLB."""
import io
import json
import math
import struct
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent
TARGETS = ["eyeBlinkLeft", "eyeBlinkRight", "eyeSquintLeft", "eyeSquintRight",
           "browInnerUp", "browDown", "mouthSmile", "mouthNeutral"]
parts = defaultdict(list)
bones = []
world = []


def joint(name, xyz, parent=None):
    i = len(bones)
    pos = np.array(xyz, dtype=np.float32)
    bones.append({"name": name, "translation": pos.tolist()})
    if parent is not None:
        bones[parent].setdefault("children", []).append(i)
        pos = world[parent] + pos
    world.append(pos)
    return i


root = joint("Root", (0, 0, 0))
pelvis = joint("Pelvis", (0, 0.98, 0), root)
spine = joint("Spine", (0, 0.17, 0), pelvis)
chest = joint("Chest", (0, 0.23, 0), spine)
neck = joint("Neck", (0, 0.20, 0), chest)
head = joint("Head", (0, 0.09, 0), neck)
eyes = {}
arms = {}
legs = {}
for side, suffix in ((-1, "Right"), (1, "Left")):
    eyes[side] = joint("Eye" + suffix, (side * .077, .146, .117), head)
    shoulder = joint("Shoulder" + suffix, (side * .21, .03, 0), chest)
    upper = joint("UpperArm" + suffix, (side * .07, -.02, 0), shoulder)
    lower = joint("Forearm" + suffix, (side * .055, -.245, .028), upper)
    hand = joint("Hand" + suffix, (-side * .15, -.145, .114), lower)
    arms[side] = (upper, lower, hand)
    thigh = joint("Thigh" + suffix, (side * .13, -.03, 0), pelvis)
    shin = joint("Shin" + suffix, (side * .044, -.43, 0), thigh)
    foot = joint("Foot" + suffix, (side * .025, -.41, .034), shin)
    legs[side] = (thigh, shin, foot)


def smooth(x):
    t = np.clip(x, 0, 1)
    return t * t * (3 - 2 * t)


def surface(material, fn, weights, nu=36, nv=24, morphs=None):
    u, v = np.meshgrid(np.linspace(0, 1, nu+1), np.linspace(0, 1, nv+1))
    p = fn(u, v).astype(np.float32)
    du = np.gradient(p, axis=1)
    dv = np.gradient(p, axis=0)
    n = np.cross(du, dv)
    magnitude = np.linalg.norm(n, axis=2, keepdims=True)
    n = np.where(magnitude > 1e-9, n / np.maximum(magnitude, 1e-9), [0, 0, 1])
    grid = np.arange(p.shape[0]*p.shape[1]).reshape(p.shape[:2])
    a, b, c, d = grid[:-1,:-1], grid[:-1,1:], grid[1:,:-1], grid[1:,1:]
    tri = np.stack([a,b,c,b,d,c],axis=-1).reshape(-1)
    pairs = weights(p) if callable(weights) else [(weights, np.ones_like(u))]
    j = np.zeros(p.shape[:2]+(4,),np.uint16)
    w = np.zeros_like(j,dtype=np.float32)
    for slot,(bone,weight) in enumerate(pairs):
        j[:,:,slot] = bone
        w[:,:,slot] = weight
    delta = {name:(shape(u,v)-p).reshape(-1,3) for name,shape in (morphs or {}).items()}
    parts[material].append((p.reshape(-1,3),n.reshape(-1,3),np.stack([u,v],-1).reshape(-1,2),
                            j.reshape(-1,4),w.reshape(-1,4),tri,delta))


def ball(material, center, radii, bone, nu=28, nv=18, jaw=0, turns=0):
    center = np.array(center)
    radii = np.array(radii)
    def fn(u,v):
        az = -u * math.tau
        lat = (v-.5)*math.pi*.9998
        y = np.sin(lat)
        x = np.cos(lat)*np.cos(az)*(1+np.minimum(y,0)*jaw)
        z = np.cos(lat)*np.sin(az)
        rough = 1 + .028*np.sin(turns*az + 10*y)*np.cos(18*y) if turns else 1
        return center + np.stack([x,y,z],-1)*radii*np.asarray(rough)[...,None]
    surface(material,fn,bone,nu,nv)


def tube(material, path, radius, bone, nu=20, nv=18, morphs=None):
    def make(curve):
        def fn(u,v):
            pos = curve(v)
            tangent = curve(v+.0001)-curve(v-.0001)
            tangent /= np.maximum(1e-9,np.linalg.norm(tangent,axis=-1,keepdims=True))
            axis = np.zeros_like(tangent)
            axis[...,2] = 1
            cross = np.cross(tangent,axis)
            basis = np.where(np.linalg.norm(cross,axis=-1,keepdims=True)<.1,
                             np.cross(tangent,[0,1,0]),cross)
            basis /= np.maximum(1e-9,np.linalg.norm(basis,axis=-1,keepdims=True))
            other = np.cross(tangent,basis)
            r = radius(v) if callable(radius) else np.full_like(v,radius)
            return pos + (np.cos(u*math.tau)[...,None]*basis + np.sin(u*math.tau)[...,None]*other)*r[...,None]
        return fn
    surface(material,make(path),bone,nu,nv,{k:make(f) for k,f in (morphs or {}).items()})


def curve(*axes):
    return lambda t: np.stack([f(t) if callable(f) else np.full_like(t,f) for f in axes],axis=-1)


def limb(material,start,end,radius,weights,nu=26,nv=24):
    start,end = np.array(start),np.array(end)
    tube(material,lambda t:start+(end-start)*t[...,None],radius,weights,nu,nv)


def body_weights(p):
    upper=smooth((p[...,1]-1.14)/.27)
    torso=smooth((p[...,1]-.97)/.22)
    return [(pelvis,1-torso),(spine,torso*(1-upper)),(chest,torso*upper)]


# Quad-sampled garment surfaces with restrained folds around elbows, cuffs and waist.
def hoodie(u,v):
    angle=-u*math.tau
    x,z=np.cos(angle),np.sin(angle)
    width=.22+.073*np.sin(np.pi*v*.82)-.14*v**9
    fold=.006*np.sin(10*angle+22*v)*(.3+np.exp(-((v-.18)/.20)**2))
    return np.stack([x*(width+fold),.98+.58*v,z*(.132+.027*np.sin(np.pi*v)+fold)],-1)


surface("Hoodie",hoodie,body_weights,64,48)
ball("Hoodie",(0,1.51,-.067),(.185,.113,.118),chest)
ball("Skin",(0,1.585,.005),(.075,.119,.072),neck)
for side in (-1,1):
    tube("Hoodie",curve(lambda t:side*.178*t,lambda t:1.46+.124*t**2,
                        lambda t:.139-.118*t*t),.027,chest)
    tube("Stitch",curve(lambda t:side*(.118+.053*t),lambda t:1.16-.14*t,
                        lambda t:.146-.024*t),.004,spine,12,24)
ball("Hoodie",(0,1.066,.105),(.184,.093,.056),spine,40,20)
for side in (-1,1):
    upper,lower,hand=arms[side]
    shoulder=world[upper]; elbow=world[lower]; wrist=world[hand]
    def arm_path(t):
        return ((1-t)**2)[...,None]*shoulder+(2*t*(1-t))[...,None]*(elbow*1.02)+(t*t)[...,None]*wrist
    def arm_weights(p, upper=upper, lower=lower):
        blend=smooth((1.28-p[...,1])/.19)
        return [(upper,1-blend),(lower,blend)]
    tube("Hoodie",arm_path,lambda t:.082-.027*t+.004*np.sin(55*t)*np.exp(-((t-.82)/.21)**2),arm_weights,26,28)
    ball("Hoodie",(wrist[0],wrist[1]+.025,wrist[2]),(.057,.05,.055),lower)
    ball("Skin",(wrist[0],wrist[1]-.020,wrist[2]),(.044,.054,.036),hand)
    thigh,shin,foot=legs[side]
    hip,knee,ankle=world[thigh],world[shin],world[foot]
    def leg_path(t):
        return ((1-t)**2)[...,None]*hip+(2*t*(1-t))[...,None]*knee+(t*t)[...,None]*ankle
    def leg_weights(p, thigh=thigh, shin=shin):
        blend=smooth((.64-p[...,1])/.28)
        return [(thigh,1-blend),(shin,blend)]
    tube("Joggers",leg_path,lambda t:.132-.063*t+.006*np.sin(47*t)*smooth(t/.44),leg_weights,26,28)
    ball("Joggers",(ankle[0],ankle[1]+.03,ankle[2]),(.069,.055,.068),shin)
    ball("Sole",(ankle[0],.04,.087),(.085,.031,.150),foot)
    ball("Sneaker",(ankle[0],.085,.087),(.081,.059,.140),foot)
    ball("Sneaker",(ankle[0],.127,.03),(.073,.055,.075),foot)
    ball("Sole",(ankle[0],.128,.087),(.046,.035,.069),foot,24,16)
    for k in range(4):
        tube("Sole",curve(lambda t,x=ankle[0]:x+.065*(t-.5),.152-k*.013,.061+k*.023),.0038,foot,8,10)
ball("Joggers",(0,.953,0),(.248,.10,.137),pelvis)
ball("Emblem",(.127,1.335,.129),(.034,.034,.015),chest,32,18)

# The clean-shaven face, independent eye geometry, and geometric eyelid controls.
ball("Skin",(0,1.808,.008),(.170,.233,.145),head,64,48,.27)
ball("Skin",(0,1.786,.136),(.027,.046,.035),head,32,24)
ball("Skin",(0,1.754,.154),(.032,.022,.029),head,32,20)
for side,suffix in ((-1,"Right"),(1,"Left")):
    x=side*.077
    ball("Skin",(side*.162,1.813,-.009),(.032,.054,.029),head)
    ball("Ear",(side*.180,1.814,.006),(.012,.031,.018),head,24,18)
    e=world[eyes[side]]
    ball("EyeWhite",e,(.048,.027,.028),eyes[side],32,24)
    ball("Iris",e+[0,0,.023],(.0135,.015,.0085),eyes[side],30,20)
    ball("Glasses",e+[0,0,.030],(.007,.009,.0035),eyes[side],24,16)
    ball("EyeWhite",e+[-.003,.005,.0325],(.0029,.0032,.0018),eyes[side],16,12)

    for upper in (True,False):
        shell_sign=1 if upper else -1
        def lid(amount):
            def shape(u,v):
                t=2*u-1
                arc=np.maximum(0,1-t*t)**.68
                inner=e[1]+shell_sign*(.022 if upper else .015)*arc
                closed=e[1]-.006*arc
                edge=inner+(closed-inner)*amount
                outside=inner+shell_sign*.040*arc
                y=edge+(outside-edge)*v
                front=e[2]+.032*np.sqrt(np.maximum(0,1-(t*.9)**2))-.028*v
                return np.stack([x+.049*t,y,front],-1)
            return shape
        surface("Lids",lid(0),head,38,12,{"eyeBlink"+suffix:lid(1),"eyeSquint"+suffix:lid(.56)})
    def brow(raise_inner=0,lower=0):
        return curve(lambda t:x+side*.096*(t-.5),
                     lambda t:e[1]+.050+.014*np.sin(np.pi*t)+raise_inner*(1-t)-lower,
                     lambda t:e[2]+.022-.046*(t-.24)**2)
    tube("Brows",brow(),lambda t:.0035+.0065*np.sin(np.pi*np.clip(t,0,1))**.65,head,12,30,
         {"browInnerUp":brow(.02),"browDown":brow(0,.013)})
    tube("Glasses",curve(lambda t:x+.067*np.cos(t*math.tau),
                          lambda t:e[1]+.051*np.sin(t*math.tau)+side*.010*np.cos(t*math.tau),
                          lambda t:e[2]+.049-side*.022*np.cos(t*math.tau)),.006,head,12,54)
    tube("Glasses",curve(lambda t:side*(.138+.038*t),lambda t:e[1]+.026-.008*t,
                         lambda t:e[2]+.034-.111*t),.004,head,10,20)
tube("Glasses",curve(lambda t:.021*(2*t-1),lambda t:1.831+.009*np.sin(np.pi*t),.171),.0048,head)
def mouth(smile):
    return curve(lambda t:.064*(2*t-1),lambda t:1.703+smile*(2*t-1)**2,
                 lambda t:.144-.030*(2*t-1)**2)
tube("Mouth",mouth(.012),lambda t:.0015+.0026*np.sin(np.pi*np.clip(t,0,1)),head,12,40,
     {"mouthSmile":mouth(.034),"mouthNeutral":mouth(0)})

ball("Hair",(0,1.988,-.008),(.169,.098,.146),head,50,32,turns=13)
for row, count in enumerate((8,7,6)):
    for i in range(count):
        fraction=i/(count-1)*2-1
        x=.153*fraction
        y=1.956+.039*row+.017*(1-fraction*fraction)+.007*math.sin(i*4.1+row)
        z=.109-.067*row-.065*abs(fraction)**2
        radius=.039+.008*(.5+.5*math.sin(i*3.9+row*2))
        ball("Hair",(x,y,z),(radius,radius*.82,radius*1.09),head,18,12,turns=9)
for side in (-1,1):
    ball("Hair",(side*.147,1.923,-.020),(.026,.058,.076),head,28,18,turns=7)
blob = bytearray()
views = []
accessors = []


def view(data, target=None):
    blob.extend(bytes((-len(blob)) % 4))
    entry={"buffer":0,"byteOffset":len(blob),"byteLength":len(data)}
    if target:
        entry["target"]=target
    views.append(entry)
    blob.extend(data)
    return len(views)-1


def accessor(array, component, kind, target=None, bounds=False):
    data=np.ascontiguousarray(array)
    item={"bufferView":view(data.tobytes(),target),"componentType":component,"count":len(data),"type":kind}
    if bounds:
        item.update(min=np.atleast_1d(data.min(0)).tolist(),max=np.atleast_1d(data.max(0)).tolist())
    accessors.append(item)
    return len(accessors)-1


def png(data):
    result=io.BytesIO()
    Image.fromarray(data.astype(np.uint8)).save(result,format="PNG",optimize=True)
    return result.getvalue()


rng=np.random.default_rng(260216)
y,x=np.mgrid[:128,:128]
weave=np.sin(x*math.tau/8)*np.sin(y*math.tau/8)
noise=rng.normal(0,.95,(128,128))
albedo=np.repeat(np.clip(240+5*weave+noise,0,255)[...,None],3,axis=2)
normal=np.stack([128+7*np.cos(x*math.tau/8),128+7*np.cos(y*math.tau/8),254+np.zeros_like(x)],-1)
images=[{"bufferView":view(png(albedo)),"mimeType":"image/png","name":"Fabric albedo"},
        {"bufferView":view(png(normal)),"mimeType":"image/png","name":"Fabric micro-normal"}]
palette={
    "Hoodie":((.042,.039,.046),.87,True),"Joggers":((.029,.027,.034),.93,True),
    "Stitch":((.018,.016,.022),.94,True),"Skin":((.78,.45,.28),.66,False),
    "Ear":((.68,.31,.20),.73,False),"Lids":((.78,.45,.28),.66,False),
    "Hair":((.019,.014,.016),.39,False),"Brows":((.031,.019,.019),.62,False),
    "Glasses":((.024,.020,.023),.26,False),"EyeWhite":((.89,.85,.78),.32,False),
    "Iris":((.21,.095,.050),.27,False),"Mouth":((.38,.155,.118),.82,False),
    "Sole":((.78,.78,.80),.77,True),"Sneaker":((.050,.048,.057),.60,True),
    "Emblem":((.092,.086,.095),.73,True),
}
materials=[]
for name,(color,roughness,fabric) in palette.items():
    pbr={"baseColorFactor":[*color,1],"metallicFactor":0,"roughnessFactor":roughness}
    material={"name":name,"pbrMetallicRoughness":pbr}
    if fabric:
        pbr["baseColorTexture"]={"index":0}
        material["normalTexture"]={"index":1,"scale":.22}
    if name=="Lids":
        material["doubleSided"]=True
    materials.append(material)

primitives=[]
triangles=vertices=0
for name,group in parts.items():
    arrays=[np.concatenate([entry[i] for entry in group]).astype("<f4") for i in range(5)]
    pos,norm,uv,j,w=arrays
    j=j.astype("<u2")
    offsets=np.cumsum([0,*[len(p[0]) for p in group[:-1]]])
    indices=np.concatenate([p[5]+offset for p,offset in zip(group,offsets)])
    triangles+=len(indices)//3
    vertices+=len(pos)
    assert np.isfinite(pos).all() and np.isfinite(norm).all()
    assert np.allclose(w.sum(axis=1),1) and np.all(w>=0)
    component, dtype = (5123,"<u2") if len(pos)<=65536 else (5125,"<u4")
    attr={key:accessor(array,c,t,34962,bounds=key=="POSITION")
          for key,array,c,t in zip(("POSITION","NORMAL","TEXCOORD_0","JOINTS_0","WEIGHTS_0"),
                                  (pos,norm,uv,j,w),(5126,5126,5126,5123,5126),
                                  ("VEC3","VEC3","VEC2","VEC4","VEC4"))}
    primitive={"attributes":attr,"indices":accessor(indices.astype(dtype),component,"SCALAR",34963),
               "material":list(palette).index(name),"mode":4}
    empty=None
    primitive["targets"]=[]
    for key in TARGETS:
        delta=np.concatenate([p[6].get(key,np.zeros_like(p[0])) for p in group]).astype("<f4")
        if np.any(delta):
            index=accessor(delta,5126,"VEC3",34962,bounds=True)
        else:
            if empty is None:
                empty=len(accessors)
                accessors.append({"componentType":5126,"count":len(pos),"type":"VEC3","min":[0,0,0],"max":[0,0,0]})
            index=empty
        primitive["targets"].append({"POSITION":index})
    primitives.append(primitive)

mesh_node=len(bones)
bones.append({"name":"PortfolioMascot","mesh":0,"skin":0})
inverse=np.repeat(np.eye(4,dtype="<f4")[None,:,:],mesh_node,axis=0)
inverse[:,3,:3]=-np.array(world)
skin={"name":"Humanoid","joints":list(range(mesh_node)),"skeleton":root,
      "inverseBindMatrices":accessor(inverse.reshape(-1,16),5126,"MAT4")}
animations=[]


def clip(name,channels):
    samplers=[]
    tracks=[]
    for node,path,times,values in channels:
        kind={"rotation":"VEC4","translation":"VEC3","weights":"SCALAR"}[path]
        values=np.asarray(values,dtype="<f4")
        if path=="weights":
            values=values.flatten()
        samplers.append({"input":accessor(np.array(times,dtype="<f4"),5126,"SCALAR",bounds=True),
                         "output":accessor(values,5126,kind),"interpolation":"LINEAR"})
        tracks.append({"sampler":len(samplers)-1,"target":{"node":node,"path":path}})
    animations.append({"name":name,"samplers":samplers,"channels":tracks})


def rotate(angle):
    return [math.sin(angle/2),0,0,math.cos(angle/2)]


clip("IdleBreathing",[(chest,"rotation",[0,1.5,3,4.5,6],list(map(rotate,[0,-.020,0,.013,0]))),
                       (spine,"rotation",[0,3,6],list(map(rotate,[0,.009,0])))])
blink=np.zeros((4,len(TARGETS)),dtype="<f4")
blink[1:3,:2]=1
clip("Blink",[(mesh_node,"weights",[0,.065,.095,.17],blink)])
gltf={"asset":{"version":"2.0","generator":"Portfolio mascot mesh generator"},
      "scene":0,"scenes":[{"nodes":[root,mesh_node]}],"nodes":bones,
      "meshes":[{"name":"Mascot","primitives":primitives,"weights":[0]*len(TARGETS),"extras":{"targetNames":TARGETS}}],
      "skins":[skin],"animations":animations,"materials":materials,"images":images,
      "textures":[{"source":0},{"source":1}],"buffers":[{"byteLength":len(blob)}],
      "bufferViews":views,"accessors":accessors}
js=json.dumps(gltf,separators=(",",":")).encode()
js+=b" "*((-len(js))%4)
blob.extend(bytes((-len(blob))%4))
data=struct.pack("<4sII",b"glTF",2,28+len(js)+len(blob))+struct.pack("<I4s",len(js),b"JSON")+js+struct.pack("<I4s",len(blob),b"BIN\0")+blob
(OUT/"mascot.glb").write_bytes(data)
print(json.dumps({"bytes":len(data),"triangles":triangles,"vertices":vertices,"primitives":len(primitives),
                  "bones":[bone["name"] for bone in bones[:-1]],"morphs":TARGETS,
                  "animations":[item["name"] for item in animations]},indent=2))
