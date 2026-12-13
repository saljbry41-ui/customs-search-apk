const fs = require('fs');
const path = require('path');

const pkgPath = path.join('android', 'app', 'src', 'main', 'java', 'com', 'sakher', 'customssearch');
fs.mkdirSync(pkgPath, { recursive: true });

fs.copyFileSync(
    path.join('native', 'CustomsNativePlugin.java'),
    path.join(pkgPath, 'CustomsNativePlugin.java')
);

const mainActivityPath = path.join(pkgPath, 'MainActivity.java');
const mainActivityCode = `package com.sakher.customssearch;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(CustomsNativePlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setFocusable(true);
            getBridge().getWebView().setFocusableInTouchMode(true);
            getBridge().getWebView().requestFocus();
        }
    }
}
`;
fs.writeFileSync(mainActivityPath, mainActivityCode, 'utf8');

const manifestPath = path.join('android', 'app', 'src', 'main', 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const permissions = `
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" />
    <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />
`;

if (!manifest.includes('MANAGE_EXTERNAL_STORAGE')) {
    manifest = manifest.replace('<application', `${permissions}\n    <application`);
}
if (!manifest.includes('requestLegacyExternalStorage')) {
    manifest = manifest.replace('<application', '<application android:requestLegacyExternalStorage="true"');
}

fs.writeFileSync(manifestPath, manifest, 'utf8');
console.log('Android native plugin and permissions configured successfully.');
