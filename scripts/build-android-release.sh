#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Library/Android/sdk}}"
tools="$sdk/build-tools/35.0.0"
signing_dir="${FINANCIAL_APP_SIGNING_DIR:-$HOME/.config/financial-app/android}"
keystore="$signing_dir/release.p12"
password="$signing_dir/release.password"
output_dir="$PWD/android/app/build/outputs/apk/release"

if [ ! -x "$tools/apksigner" ] || [ ! -x "$tools/zipalign" ]; then
  printf 'Pasang Android SDK Build Tools 35.0.0 di %s\n' "$sdk" >&2
  exit 1
fi
if [ ! -r "$keystore" ] || [ ! -r "$password" ]; then
  printf 'Keystore rilis dan file password diperlukan di %s\n' "$signing_dir" >&2
  exit 1
fi

export ANDROID_HOME="$sdk"
npm run build -- --mode production

# Make sure the bundled app can sign in to the real project.
if ! grep -Fq 'financial-app-61bf2' dist/assets/*.js ||
  grep -Fq 'demo-financial-app' dist/assets/*.js; then
  printf 'Build Android harus memakai konfigurasi Firebase produksi financial-app-61bf2.\n' >&2
  exit 1
fi
npx cap sync android
(cd android && ./gradlew :app:assembleRelease)

signing_stage=$(mktemp -d "$output_dir/.signing.XXXXXX")
trap 'rm -rf -- "$signing_stage"' EXIT

"$tools/zipalign" -P 16 4 "$output_dir/app-release-unsigned.apk" "$signing_stage/aligned.apk"
"$tools/apksigner" sign --ks "$keystore" --ks-key-alias financial-app \
  --ks-pass "file:$password" --out "$signing_stage/signed.apk" "$signing_stage/aligned.apk" </dev/null
"$tools/zipalign" -c -P 16 4 "$signing_stage/signed.apk"
"$tools/apksigner" verify --verbose --print-certs "$signing_stage/signed.apk"

mv -f "$signing_stage/signed.apk" "$output_dir/financial-app.apk"
printf 'APK: %s\n' "$output_dir/financial-app.apk"
