plugins {
    id("com.android.application")
}

android {
    namespace = "studio.nova.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "studio.nova.app"
        minSdk = 26
        targetSdk = 35
        versionCode = (project.findProperty("novaVersionCode") as String?)?.toIntOrNull() ?: 1
        versionName = project.findProperty("novaVersion") as String? ?: "1.0.0"
    }

    signingConfigs {
        create("release") {
            val storePath = System.getenv("NOVA_KEYSTORE")
            if (storePath != null) {
                storeFile = file(storePath)
                storePassword = System.getenv("NOVA_STORE_PASSWORD")
                keyAlias = System.getenv("NOVA_KEY_ALIAS")
                keyPassword = System.getenv("NOVA_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = if (System.getenv("NOVA_KEYSTORE") != null) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
