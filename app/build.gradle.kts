plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.mlbbhub.companion"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.mlbbhub.companion"
        minSdk = 26
        targetSdk = 34
        versionCode = 310
        versionName = "3.1.0-MLBBHUB-ULTIMATE"
    }

    signingConfigs {
        getByName("debug") {
            storeFile = file("mlbb-companion-signing.jks")
            storePassword = "mlbbcompanion200"
            keyAlias = "mlbb_companion_key"
            keyPassword = "mlbbcompanion200"
        }
        create("release") {
            storeFile = file("mlbb-companion-signing.jks")
            storePassword = "mlbbcompanion200"
            keyAlias = "mlbb_companion_key"
            keyPassword = "mlbbcompanion200"
        }
    }

    buildTypes {
        getByName("debug") {
            signingConfig = signingConfigs.getByName("debug")
        }
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.11.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.8.1")
}
