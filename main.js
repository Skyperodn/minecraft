import * as THREE from 'three';
import { PointerLockControls } from './jsm/controls/PointerLockControls.js';

// 1. Scene
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87CEEB); // Sky blue background

// 2. Camera
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);

// 3. Renderer
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// 4. Lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.8);
scene.add(ambientLight);
const directionalLight = new THREE.DirectionalLight(0xffffff, 0.5);
directionalLight.position.set(5, 10, 7.5);
scene.add(directionalLight);

// 5. Controls
const controls = new PointerLockControls(camera, document.body);
scene.add(controls.object);

document.addEventListener('click', () => {
    controls.lock();
});

// 6. World Generation
const worldSize = 20;
const blockSize = 1;

// Materials
const grassMaterial = new THREE.MeshStandardMaterial({ color: 0x228B22 }); // Forest green
const dirtMaterial = new THREE.MeshStandardMaterial({ color: 0x8B4513 }); // Saddle brown

// Geometries
const blockGeometry = new THREE.BoxGeometry(blockSize, blockSize, blockSize);

// Instanced Meshes
const maxGrassBlocks = worldSize * worldSize * 5; // Start with a higher capacity
const maxDirtBlocks = worldSize * worldSize * 5;  // Start with a higher capacity
const grassInstancedMesh = new THREE.InstancedMesh(blockGeometry, grassMaterial, maxGrassBlocks);
const dirtInstancedMesh = new THREE.InstancedMesh(blockGeometry, dirtMaterial, maxDirtBlocks);
scene.add(grassInstancedMesh);
scene.add(dirtInstancedMesh);

const matrix = new THREE.Matrix4();
let grassIndex = 0;
let dirtIndex = 0;

// Grass layer
for (let x = -worldSize / 2; x < worldSize / 2; x++) {
    for (let z = -worldSize / 2; z < worldSize / 2; z++) {
        matrix.setPosition(x * blockSize, 0, z * blockSize);
        grassInstancedMesh.setMatrixAt(grassIndex++, matrix);
    }
}
grassInstancedMesh.count = grassIndex;

// Dirt layers
for (let y = -1; y > -3; y--) {
    for (let x = -worldSize / 2; x < worldSize / 2; x++) {
        for (let z = -worldSize / 2; z < worldSize / 2; z++) {
            matrix.setPosition(x * blockSize, y, z * blockSize);
            dirtInstancedMesh.setMatrixAt(dirtIndex++, matrix);
        }
    }
}
dirtInstancedMesh.count = dirtIndex;

grassInstancedMesh.instanceMatrix.needsUpdate = true;
dirtInstancedMesh.instanceMatrix.needsUpdate = true;

// 7. Player Movement & State
const keys = {};
let selectedBlock = 'grass';

document.addEventListener('keydown', (event) => {
    keys[event.code] = true;
    if (event.code === 'Digit1') selectedBlock = 'grass';
    if (event.code === 'Digit2') selectedBlock = 'dirt';
});
document.addEventListener('keyup', (event) => { keys[event.code] = false; });

const velocity = new THREE.Vector3();
const direction = new THREE.Vector3();
const moveSpeed = 5.0;
const jumpHeight = 8.0;
const gravity = -30.0;
let onGround = false;
const playerHeight = 1.8;
const groundLevel = 0.5 + playerHeight;
controls.object.position.set(0, groundLevel + 2, 10); // Start reasonably above ground

// 8. Block Interaction
const raycaster = new THREE.Raycaster();
const highlightMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: 0.7 });
const highlightGeometry = new THREE.BoxGeometry(blockSize + 0.01, blockSize + 0.01, blockSize + 0.01);
const highlightMesh = new THREE.Mesh(highlightGeometry, highlightMaterial);
highlightMesh.visible = false;
scene.add(highlightMesh);

let intersects = [];

document.addEventListener('mousedown', (event) => {
    if (!controls.isLocked) return;

    if (intersects.length > 0 && intersects[0].instanceId !== undefined) {
        const intersect = intersects[0];
        const mesh = intersect.object;
        const instanceId = intersect.instanceId;

        if (event.button === 0) { // Left click - break block
            const lastMatrix = new THREE.Matrix4();
            mesh.getMatrixAt(mesh.count - 1, lastMatrix);
            mesh.setMatrixAt(instanceId, lastMatrix);
            mesh.count--;
            mesh.instanceMatrix.needsUpdate = true;
            highlightMesh.visible = false;
        } else if (event.button === 2) { // Right click - place block
            const normal = intersect.face.normal.clone();
            const matrix = new THREE.Matrix4();
            mesh.getMatrixAt(instanceId, matrix);
            const position = new THREE.Vector3().setFromMatrixPosition(matrix);
            const newPosition = position.add(normal);

            const newBlockMesh = selectedBlock === 'grass' ? grassInstancedMesh : dirtInstancedMesh;
            if (newPosition.distanceTo(controls.object.position) < 1.5) return;

            if (newBlockMesh.count < newBlockMesh.instanceMatrix.array.length / 16) {
                const newMatrix = new THREE.Matrix4().setPosition(newPosition);
                newBlockMesh.setMatrixAt(newBlockMesh.count, newMatrix);
                newBlockMesh.count++;
                newBlockMesh.instanceMatrix.needsUpdate = true;
            }
        }
    }
});

// Handle window resizing
window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// Animation loop
const clock = new THREE.Clock();
function animate() {
    requestAnimationFrame(animate);
    const delta = clock.getDelta();

    // Physics
    if (controls.isLocked) {
        velocity.x -= velocity.x * 10.0 * delta;
        velocity.z -= velocity.z * 10.0 * delta;
        velocity.y += gravity * delta;

        direction.z = Number(keys['KeyW']) - Number(keys['KeyS']);
        direction.x = Number(keys['KeyD']) - Number(keys['KeyA']);

        // prevent NaN values when normalizing a zero vector
        if (direction.lengthSq() > 0) {
            direction.normalize();
        }

        if (keys['KeyW'] || keys['KeyS']) velocity.z -= direction.z * moveSpeed * 10.0 * delta;
        if (keys['KeyA'] || keys['KeyD']) velocity.x -= direction.x * moveSpeed * 10.0 * delta;

        if (keys['Space'] && onGround) {
            velocity.y = jumpHeight;
        }

        controls.moveRight(-velocity.x * delta);
        controls.moveForward(-velocity.z * delta);
        controls.object.position.y += (velocity.y * delta);

        if (controls.object.position.y < groundLevel) {
            velocity.y = 0;
            controls.object.position.y = groundLevel;
            onGround = true;
        } else {
            onGround = false;
        }
    }

    // Raycasting
    if (controls.isLocked) {
        raycaster.setFromCamera({ x: 0, y: 0 }, camera);
        intersects = raycaster.intersectObjects([grassInstancedMesh, dirtInstancedMesh]);

        if (intersects.length > 0 && intersects[0].instanceId !== undefined) {
            const intersect = intersects[0];
            const mesh = intersect.object;
            const instanceId = intersect.instanceId;
            const matrix = new THREE.Matrix4();
            mesh.getMatrixAt(instanceId, matrix);
            const position = new THREE.Vector3().setFromMatrixPosition(matrix);
            highlightMesh.position.copy(position);
            highlightMesh.visible = true;
        } else {
            highlightMesh.visible = false;
        }
    } else {
        highlightMesh.visible = false;
    }

    renderer.render(scene, camera);
}

animate();
