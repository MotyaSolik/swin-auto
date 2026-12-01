plugins {
    id("com.android.application")
}

// Веб-версия игры (index.html + js/) копируется в assets приложения
val copyWeb by tasks.registering(Sync::class) {
    from(rootDir.parentFile) {
        include("index.html", "js/**", "assets/**")
    }
    into(layout.buildDirectory.dir("webassets"))
}

android {
    namespace = "com.swinauto.game"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.swinauto.game"
        minSdk = 24
        targetSdk = 35
        versionCode = (project.findProperty("versionCode") as String?)?.toIntOrNull() ?: 1
        // с 30-й сборки — линейка 1.1: 30 → «1.1», 31 → «1.1.1» и т.д.
        versionName = if (versionCode >= 30) (if (versionCode == 30) "1.1" else "1.1." + (versionCode - 30)) else "1.0." + versionCode
    }

    // Постоянный ключ подписи берётся из секретов GitHub (см. README).
    // Без него (локальная сборка) APK подписывается отладочным ключом.
    val keyFile = rootProject.file("swinauto.keystore")
    val keyPass = System.getenv("KEYSTORE_PASSWORD")
    val hasKey = keyFile.exists() && !keyPass.isNullOrEmpty()
    signingConfigs {
        create("swin") {
            storeFile = keyFile
            storePassword = keyPass
            keyAlias = System.getenv("KEY_ALIAS") ?: "swinauto"
            keyPassword = System.getenv("KEY_PASSWORD") ?: keyPass
        }
    }

    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("webassets"))

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName(if (hasKey) "swin" else "debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

tasks.named("preBuild") { dependsOn(copyWeb) }
