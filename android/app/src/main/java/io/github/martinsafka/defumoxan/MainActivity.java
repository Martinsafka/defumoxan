package io.github.martinsafka.defumoxan;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Until the page has painted, a WebView is white. Give it the page's own background,
        // which the resource picks for the light or the dark colour scheme.
        if (getBridge() != null) {
            getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.page_background));
        }
    }
}
