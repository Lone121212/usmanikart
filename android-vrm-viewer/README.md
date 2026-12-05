# VRM Viewer for Android

A standalone Android app for opening and inspecting `.vrm` avatar files.

## Features
- Import VRM files from device storage using Android's document picker
- Real-time 3D rendering with original VRM textures and material colours
- One-finger orbit, pinch zoom, and two-finger pan through OrbitControls
- Reset camera and optional auto-rotation
- Six background colours and three lighting presets
- Runs the viewer engine locally from the APK assets after installation

## Build
The GitHub Actions workflow at `.github/workflows/android-apk.yml` installs the JavaScript dependencies, bundles the Three.js/three-vrm viewer into Android assets, and builds a debug APK. The APK is uploaded as the `vrm-viewer-debug-apk` workflow artifact.

Package: `com.lone121212.vrmviewer`  
Minimum Android: 8.0 (API 26)  
Target Android: API 35
