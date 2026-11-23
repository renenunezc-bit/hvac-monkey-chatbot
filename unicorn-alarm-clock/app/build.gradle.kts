plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.family.unicornalarm"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.family.unicornalarm"
        minSdk = 26
        // The Echo Show LineageOS ROM is Android 11 (API 30).
        targetSdk = 30
        versionCode = 2
        versionName = "1.1"
    }

    // Fixed debug key kept in the repo so every build can install over the previous one.
    signingConfigs {
        getByName("debug") {
            storeFile = file("debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    lint { abortOnError = false; checkReleaseBuilds = false }
}
