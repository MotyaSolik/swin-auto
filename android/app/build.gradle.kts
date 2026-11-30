plugins {
    id("com.android.application")
}

// Веб-версия игры (index.html + js/) копируется в assets приложения
val copyWeb by tasks.registering(Sync::class) {
    from(rootDir.parentFile) {
        include("index.html", "js/**")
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
        versionName = "1.0." + versionCode
    }

    // Постоянный ключ: новые версии ставятся поверх старых, сохранения не теряются
    signingConfigs {
        create("swin") {
            storeFile = rootProject.file("swinauto.keystore")
            storePassword = "swinauto-hrju"
            keyAlias = "swinauto"
            keyPassword = "swinauto-hrju"
        }
    }

    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("webassets"))

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("swin")
        }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("swin")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

tasks.named("preBuild") { dependsOn(copyWeb) }
