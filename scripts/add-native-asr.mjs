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
