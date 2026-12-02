let segments = [
  { id: 1, from: 0, to: 1, x1: 0, y1: 0, z1: 0, x2: 837, y2: 0, z2: 0, dn: 25, type: 'pipe', branch: 'Основная' },
  { id: 2, from: 1, to: 2, x1: 837, y1: 0, z1: 0, x2: 837, y2: 613, z2: 0, dn: 25, type: 'elbow', branch: 'Основная' },
  { id: 3, from: 1, to: 3, x1: 837, y1: 0, z1: 0, x2: 837, y2: 0, z2: -450, dn: 18, type: 'tee', branch: 'Врезка 1' }
];

const container = document.getElementById('viewerContainer');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 1, 100000);
camera.position.set(1200, 1200, 1200);
camera.up.set(0, 0, 1);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(container.clientWidth, container.clientHeight);
container.appendChild(renderer.domElement);

const controls = new THREE.OrbitControls(camera, renderer.domElement);
scene.add(new THREE.AmbientLight(0xffffff, 0.7));
const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
dirLight.position.set(2000, 3000, 4000);
scene.add(dirLight);

const pipeGroup = new THREE.Group();
scene.add(pipeGroup);
scene.add(new THREE.AxesHelper(600));

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = container.clientWidth / container.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(container.clientWidth, container.clientHeight);
});

function renderAll() {
  while (pipeGroup.children.length) pipeGroup.remove(pipeGroup.children[0]);
  const fBranch = document.getElementById('filterBranch').value;
  const minDn = parseFloat(document.getElementById('filterMinDn').value) || 18;

  const branches = ['ALL', ...new Set(segments.map(s => s.branch))];
  const sel = document.getElementById('filterBranch');
  if (sel.options.length !== branches.length) {
    sel.innerHTML = branches.map(b => `<option value="${b}">${b === 'ALL' ? 'Все ветки' : b}</option>`).join('');
    sel.value = fBranch;
  }

  const listEl = document.getElementById('segList');
  listEl.innerHTML = '';
  let scad = '$fn = 36;\nmodule pipe_seg(p1, p2, d) {\n  v = p2 - p1; len = norm(v);\n  if (len > 0) translate(p1) rotate([0, acos(v.z/len), atan2(v.y, v.x)]) cylinder(h=len, d=d);\n}\n\n';

  segments.filter(s => (fBranch === 'ALL' || s.branch === fBranch) && s.dn >= minDn).forEach(s => {
    const p1 = new THREE.Vector3(s.x1, s.y1, s.z1);
    const p2 = new THREE.Vector3(s.x2, s.y2, s.z2);
    const dir = new THREE.Vector3().subVectors(p2, p1);
    const len = dir.length();
    if (len > 0) {
      const colorMap = { pipe: 0x0284c7, elbow: 0xf59e0b, tee: 0xa855f7, valve: 0xef4444 };
      const mat = new THREE.MeshStandardMaterial({ color: colorMap[s.type] || 0x0284c7, metalness: 0.4, roughness: 0.3 });
      const geom = new THREE.CylinderGeometry(s.dn / 2, s.dn / 2, len, 24);
      const mesh = new THREE.Mesh(geom, mat);
      mesh.position.copy(p1).addScaledVector(dir, 0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      pipeGroup.add(mesh);

      const joint = new THREE.Mesh(new THREE.SphereGeometry(s.dn * 0.55, 16, 16), mat);
      joint.position.copy(p2);
      pipeGroup.add(joint);
    }

    scad += `// Узел ${s.from}->${s.to} (${s.branch})\npipe_seg([${Math.round(s.x1)}, ${Math.round(s.y1)}, ${Math.round(s.z1)}], [${Math.round(s.x2)}, ${Math.round(s.y2)}, ${Math.round(s.z2)}], ${s.dn});\n`;

    const div = document.createElement('div');
    div.className = 'seg-item';
    div.innerHTML = `<span><b>#${s.to}</b> [${s.branch}] Ø${s.dn}мм L=${Math.round(len)}мм</span><button style="background:#dc2626;padding:3px 7px;" onclick="removeSeg(${s.id})">X</button>`;
    listEl.appendChild(div);
  });

  document.getElementById('scadOutput').value = scad;
}

function addManualSegment() {
  const len = Math.max(1, parseFloat(document.getElementById('inLen').value) || 500);
  const dn = Math.min(10000, Math.max(18, parseFloat(document.getElementById('inDn').value) || 18));
  const fromId = parseInt(document.getElementById('inNode').value) || 0;
  const az = (parseFloat(document.getElementById('inAz').value) || 0) * Math.PI / 180;
  const pitch = (parseFloat(document.getElementById('inPitch').value) || 0) * Math.PI / 180;
  const type = document.getElementById('inType').value;
  const branch = document.getElementById('inBranch').value || 'Основная';

  const prev = segments.find(s => s.to === fromId);
  const x1 = prev ? prev.x2 : 0, y1 = prev ? prev.y2 : 0, z1 = prev ? prev.z2 : 0;
  const hLen = len * Math.cos(pitch);
  const x2 = x1 + hLen * Math.cos(az), y2 = y1 + hLen * Math.sin(az), z2 = z1 + len * Math.sin(pitch);
  const nextTo = (segments.reduce((m, s) => Math.max(m, s.to), 0)) + 1;

  segments.push({ id: Date.now(), from: fromId, to: nextTo, x1, y1, z1, x2, y2, z2, dn, type, branch });
  document.getElementById('inNode').value = nextTo;
  renderAll();
}

function removeSeg(id) {
  segments = segments.filter(s => s.id !== id);
  renderAll();
}

function copyScad() {
  const ta = document.getElementById('scadOutput');
  ta.select();
  document.execCommand('copy');
  alert('Код скопирован! Вставьте его в ://ochafik.com');
}

renderAll();
