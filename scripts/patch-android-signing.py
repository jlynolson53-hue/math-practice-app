import json
import os
import re

with open("package.json", "r", encoding="utf-8") as f:
    version_name = json.load(f)["version"]

version_code = max(3, int(os.environ.get("RUN_NUMBER", "3")))

gradle_path = "android/app/build.gradle"
with open(gradle_path, "r", encoding="utf-8") as f:
    txt = f.read()

txt = re.sub(r"versionCode\s+\d+", f"versionCode {version_code}", txt)
txt = re.sub(r'versionName\s+"[^"]+"', f'versionName "{version_name}"', txt)

signing_block = """    signingConfigs {
        release {
            storeFile file("release.p12")
            storeType "PKCS12"
            storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
            keyAlias System.getenv("ANDROID_KEY_ALIAS")
            keyPassword System.getenv("ANDROID_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release"""

target = "    buildTypes {\n        release {"
assert target in txt, "Expected buildTypes.release block not found in android/app/build.gradle"
txt = txt.replace(target, signing_block, 1)

with open(gradle_path, "w", encoding="utf-8") as f:
    f.write(txt)

print(f"Patched build.gradle: versionCode={version_code}, versionName={version_name}")
