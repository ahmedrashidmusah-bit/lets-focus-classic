const { withMainActivity, withAndroidManifest } = require("@expo/config-plugins");

/**
 * Two things are needed for Android OAuth deep-link redirects to work:
 *
 * 1. singleTask launchMode on MainActivity — without this, Android creates a
 *    NEW MainActivity instance when the deep link fires, which crashes the app
 *    because two JS bundles are running simultaneously. singleTask ensures the
 *    existing instance is reused and onNewIntent is called instead.
 *
 * 2. onNewIntent override — delivers the redirect URL to the running JS bundle
 *    when the app is already in the foreground/background (warm start).
 */

function withAndroidAuthIntent(config) {
  // Step 1: set launchMode="singleTask" on MainActivity in AndroidManifest.xml
  config = withAndroidManifest(config, (config) => {
    const manifest = config.modResults.manifest;
    const application = manifest.application?.[0];
    if (!application) return config;

    const activities = application.activity ?? [];
    const mainActivity = activities.find(
      (a) =>
        a.$?.["android:name"] === ".MainActivity" ||
        a.$?.["android:name"] === "com.example.letsfocusclassic.MainActivity",
    );

    if (mainActivity) {
      mainActivity.$["android:launchMode"] = "singleTask";
    }

    return config;
  });

  // Step 2: add onNewIntent override to MainActivity.kt
  config = withMainActivity(config, (config) => {
    const snippet = `
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
  }
`;

    let contents = config.modResults.contents;

    if (!contents.includes("import android.content.Intent")) {
      if (contents.includes("import android.os.Bundle")) {
        contents = contents.replace(
          "import android.os.Bundle",
          "import android.os.Bundle\nimport android.content.Intent",
        );
      }
    }

    if (!contents.includes("override fun onNewIntent")) {
      const match = contents.match(/class MainActivity[^{]*\{/);
      if (match) {
        const at = match.index + match[0].length;
        contents = contents.slice(0, at) + snippet + contents.slice(at);
      }
    }

    config.modResults.contents = contents;
    return config;
  });

  return config;
}

module.exports = withAndroidAuthIntent;
