const fs = require('fs');
const path = require('path');
const {
  withAppBuildGradle,
  withDangerousMod,
  withMainApplication,
} = require('expo/config-plugins');

const KOTLIN_FILES = ['BackupModule.kt', 'BackupPackage.kt', 'BackupScheduler.kt', 'BackupWorker.kt'];

function withAndroidBackup(config) {
  config = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      const projectRoot = modConfig.modRequest.projectRoot;
      const srcDir = path.join(
        projectRoot,
        'modules',
        'android-backup',
        'android',
        'src',
        'main',
        'java',
        'com',
        'expensetracker',
        'backup',
      );
      const destDir = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        'com',
        'expensetracker',
        'backup',
      );
      fs.mkdirSync(destDir, { recursive: true });
      for (const file of KOTLIN_FILES) {
        fs.copyFileSync(path.join(srcDir, file), path.join(destDir, file));
      }

      const proguardPath = path.join(
        modConfig.modRequest.platformProjectRoot,
        'app',
        'proguard-rules.pro',
      );
      if (fs.existsSync(proguardPath)) {
        const current = fs.readFileSync(proguardPath, 'utf8');
        const rules = [
          '-keep class com.expensetracker.backup.** { *; }',
          '-keep class * extends androidx.room.RoomDatabase { *; }',
          '-keep class androidx.work.** { *; }',
          '-dontwarn androidx.work.**',
        ];
        const missing = rules.filter((r) => !current.includes(r));
        if (missing.length > 0) {
          fs.writeFileSync(proguardPath, `${current.trimEnd()}\n${missing.join('\n')}\n`, 'utf8');
        }
      }
      return modConfig;
    },
  ]);

  config = withAppBuildGradle(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    if (!contents.includes('androidx.work:work-runtime-ktx')) {
      contents = contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n    implementation("androidx.work:work-runtime-ktx:2.9.1")\n    implementation("androidx.documentfile:documentfile:1.0.1")`,
      );
    }
    modConfig.modResults.contents = contents;
    return modConfig;
  });

  config = withMainApplication(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    if (!contents.includes('com.expensetracker.backup.BackupPackage')) {
      contents = contents.replace(
        /(package\s+[^\r\n]+)/,
        `$1\nimport com.expensetracker.backup.BackupPackage`,
      );
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n              add(BackupPackage())`,
      );
    }
    modConfig.modResults.contents = contents;
    return modConfig;
  });

  return config;
}

module.exports = withAndroidBackup;
