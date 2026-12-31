import fs from 'node:fs';
const java = 'android/app/src/main/java/';
fs.mkdirSync(java + 'ir/tanin/asr', { recursive: true });
fs.copyFileSync('native/AsrPlugin.java', java + 'ir/tanin/asr/AsrPlugin.java');
const id = 'ir.tpmm286.amirreza.taninMaddahi';
fs.writeFileSync(java + id.replaceAll('.', '/') + '/MainActivity.java', `package ${id};

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        registerPlugin(ir.tanin.asr.AsrPlugin.class);
        super.onCreate(state);
    }
}
`);

fs.copyFileSync('native/AsrService.java', java + 'ir/tanin/asr/AsrService.java');
const mf = 'android/app/src/main/AndroidManifest.xml';
let xml = fs.readFileSync(mf, 'utf8');
if (!xml.includes('ir.tanin.asr.AsrService')) {
  const perms = ['FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_DATA_SYNC', 'WAKE_LOCK']
    .map((p) => `    <uses-permission android:name="android.permission.${p}" />\n`).join('');
  xml = xml
    .replace('</application>', '    <service android:name="ir.tanin.asr.AsrService" android:exported="false" android:foregroundServiceType="dataSync" />\n    </application>')
    .replace('</manifest>', perms + '</manifest>');
  fs.writeFileSync(mf, xml);
}

fs.copyFileSync('native/PlayService.java', java + 'ir/tanin/asr/PlayService.java');
xml = fs.readFileSync(mf, 'utf8');
if (!xml.includes('ir.tanin.asr.PlayService')) {
  xml = xml
    .replace('</application>', '    <service android:name="ir.tanin.asr.PlayService" android:exported="false" android:foregroundServiceType="mediaPlayback" />\n    </application>')
    .replace('</manifest>', '    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />\n</manifest>');
  fs.writeFileSync(mf, xml);
}
