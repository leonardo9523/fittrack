import groovy.json.JsonSlurper
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

fun lerPropriedades(arquivo: File) = Properties().apply { if (arquivo.exists()) arquivo.inputStream().use { load(it) } }

// A mesma chave do app do celular, guardada fora do repositório
val pastaDaChave = File(System.getProperty("user.home"), ".fittrack")
val chave = lerPropriedades(File(pastaDaChave, "assinatura.properties"))

// Os emuladores precisam do mesmo projeto usado pelo site, que está no .env
val projetoDosEmuladores = lerPropriedades(rootProject.file("../.env")).getProperty("VITE_FIREBASE_PROJECT_ID", "demo-fittrack").trim('"', '\'', ' ')

// Firebase real, só na versão final: { projeto, chave, app }. O arquivo não é versionado
@Suppress("UNCHECKED_CAST")
fun lerFirebase(): List<String> {
    val arquivo = rootProject.file("google-services.json")
    if (!arquivo.exists()) {
        logger.warn("Sem relogio/google-services.json: a versão final compila, mas não abre.")
        return listOf("", "", "")
    }
    val dados = JsonSlurper().parse(arquivo) as Map<String, Any>
    val app = (dados["client"] as List<Map<String, Any>>).first {
        ((it["client_info"] as Map<String, Any>)["android_client_info"] as Map<String, Any>)["package_name"] == "com.leonardo9523.fittrack.relogio"
    }
    return listOf(
        (dados["project_info"] as Map<String, String>).getValue("project_id"),
        (app["api_key"] as List<Map<String, String>>).first().getValue("current_key"),
        (app["client_info"] as Map<String, String>).getValue("mobilesdk_app_id")
    )
}

android {
    namespace = "com.leonardo9523.fittrack.relogio"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.leonardo9523.fittrack.relogio"
        minSdk = 30
        targetSdk = 36
        versionCode = 1
        versionName = "1.0"
    }
    signingConfigs {
        if (!chave.isEmpty) create("final") {
            storeFile = File(pastaDaChave, chave.getProperty("arquivo"))
            storePassword = chave.getProperty("senha")
            keyAlias = chave.getProperty("nome")
            keyPassword = chave.getProperty("senha")
        }
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    buildTypes {
        fun com.android.build.api.dsl.ApplicationBuildType.firebase(emuladores: Boolean, dados: List<String>) {
            buildConfigField("boolean", "EMULADORES", "$emuladores")
            listOf("PROJETO", "CHAVE", "APP").zip(dados).forEach { (nome, valor) -> buildConfigField("String", "FIREBASE_$nome", "\"$valor\"") }
        }
        // Desenvolvimento: usa os emuladores e fica ao lado da versão final, sem substituí-la
        debug {
            applicationIdSuffix = ".dev"
            firebase(true, listOf(projetoDosEmuladores, "emulador", "1:1:android:1"))
        }
        release {
            signingConfig = signingConfigs.findByName("final")
            // O relógio é lento: sem reduzir o código, o app demora a abrir
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            firebase(false, lerFirebase())
        }
    }
    // Casos que o site e o relógio precisam cumprir igualmente
    sourceSets["test"].resources.srcDir("../../tests/casos")
}

kotlin { jvmToolchain(21) }

dependencies {
    implementation(platform("com.google.firebase:firebase-bom:34.19.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("androidx.activity:activity-compose:1.12.4")
    implementation("androidx.wear.compose:compose-foundation:1.6.2")
    implementation("androidx.wear.compose:compose-material3:1.6.2")
    implementation("androidx.wear.compose:compose-navigation:1.6.2")
    implementation("androidx.wear:wear-ongoing:1.1.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")
}
