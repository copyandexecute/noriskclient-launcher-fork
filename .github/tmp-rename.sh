set -eo pipefail
echo "--- Listing content BEFORE rename ---"
echo "Output path: ./src-tauri/target/universal-apple-darwin/debug/bundle"
ls -R "./src-tauri/target/universal-apple-darwin/debug/bundle" || true 
echo "-----------------------------------"

APP_BASE_NAME="NoRisk Launcher" # Dein productName
ARTIFACT_DIR_DMG=./src-tauri/target/universal-apple-darwin/debug/bundle/dmg
ARTIFACT_DIR_APP=./src-tauri/target/universal-apple-darwin/debug/bundle/macos
RENAMED_DIR="$ARTIFACT_DIR_APP/renamed"

echo "Listing content of $ARTIFACT_DIR_DMG and $ARTIFACT_DIR_APP"
ls -R "$ARTIFACT_DIR_DMG" || true
ls -R "$ARTIFACT_DIR_APP" || true
mkdir -p "$RENAMED_DIR"

for BINARY in "$ARTIFACT_DIR_APP/${APP_BASE_NAME}.app/Contents/MacOS"/*; do
  lipo "$BINARY" -verify_arch arm64 x86_64
done

for ARCH in arm64 x86_64; do
  ASSET="$RENAMED_DIR/NoRiskClient-MacOS-$ARCH"
  cp "$ARTIFACT_DIR_DMG"/*.dmg "$ASSET.dmg"
  cp "$ARTIFACT_DIR_APP/${APP_BASE_NAME}.app.tar.gz" "$ASSET.app.tar.gz"
  cp "$ARTIFACT_DIR_APP/${APP_BASE_NAME}.app.tar.gz.sig" "$ASSET.app.tar.gz.sig"
done

echo "Final content of $RENAMED_DIR after move"
ls -R "$RENAMED_DIR" || true

echo "--- Listing content AFTER rename ---"
echo "Output path: ./src-tauri/target/universal-apple-darwin/debug/bundle"
ls -R "./src-tauri/target/universal-apple-darwin/debug/bundle" || true
echo "-----------------------------------"
