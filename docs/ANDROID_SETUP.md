# Android Development Setup Guide for CipherChat

## 📱 Option 2: Build and Run on Android Device

This guide will help you set up Android development on Windows and run CipherChat on your Android device.

---

## Prerequisites

- Windows 10/11 (64-bit)
- At least 8GB RAM (16GB recommended)
- ~10GB free disk space
- Android device with USB debugging enabled

---

## Step 1: Install Android Studio

### Download and Install

1. Download Android Studio from: https://developer.android.com/studio
2. Run the installer (Android Studio Hedgehog 2023.1.1 or later)
3. During installation, make sure to install:
   - ✅ Android SDK
   - ✅ Android SDK Platform
   - ✅ Android Virtual Device (optional, for emulator)

### Configure Android SDK

1. Open Android Studio
2. Click **"More Actions" → "SDK Manager"**
3. In **SDK Platforms** tab, install:
   - ✅ Android 14.0 (API 34) or Android 13.0 (API 33)
4. In **SDK Tools** tab, install:
   - ✅ Android SDK Build-Tools
   - ✅ Android SDK Platform-Tools
   - ✅ Android SDK Command-line Tools
   - ✅ Android Emulator (optional)

---

## Step 2: Set Environment Variables

Add these to your Windows environment variables:

1. Open **System Properties → Environment Variables**
2. Add to **User variables**:

```
ANDROID_HOME = C:\Users\<YourUsername>\AppData\Local\Android\Sdk
```

3. Add to **Path** variable:
```
%ANDROID_HOME%\platform-tools
%ANDROID_HOME%\tools
%ANDROID_HOME%\tools\bin
```

4. **Restart your terminal/PowerShell** for changes to take effect

### Verify Installation

Open a new PowerShell window and run:
```powershell
adb --version
```

You should see output like: `Android Debug Bridge version 1.0.41`

---

## Step 3: Enable USB Debugging on Your Android Device

### On Your Android Phone:

1. Go to **Settings → About Phone**
2. Tap **Build Number** 7 times to enable Developer Options
3. Go back to **Settings → System → Developer Options**
4. Enable **USB Debugging**
5. Connect your phone to your PC via USB cable
6. On your phone, tap **Allow** when prompted for USB debugging permission

### Verify Device Connection

```powershell
adb devices
```

You should see your device listed:
```
List of devices attached
ABC123XYZ    device
```

If it shows "unauthorized", check your phone for the authorization prompt.

---

## Step 4: Install Project Dependencies

Navigate to your project directory:

```powershell
cd D:\projects\test
npm install
```

Then install mobile app dependencies:

```powershell
cd apps\mobile
npm install
```

---

## Step 5: Build and Run on Android

### Option A: Run on Physical Device (Recommended)

1. Make sure your device is connected and shows in `adb devices`
2. From the `apps/mobile` directory, run:

```powershell
npx react-native run-android
```

This will:
- Build the Android APK
- Install it on your device
- Start the Metro bundler
- Launch the app

### Option B: Run on Emulator

1. Open Android Studio
2. Click **Device Manager** (phone icon in toolbar)
3. Create a new virtual device if you don't have one
4. Start the emulator
5. Run:

```powershell
npx react-native run-android
```

---

## Step 6: Start Metro Bundler (If Not Auto-Started)

In a separate terminal:

```powershell
cd D:\projects\test\apps\mobile
npx react-native start
```

Keep this terminal open while developing.

---

## Troubleshooting

### Error: "SDK location not found"

Create `android/local.properties`:
```
sdk.dir=C:\\Users\\<YourUsername>\\AppData\\Local\\Android\\Sdk
```

### Error: "Unable to load script"

1. Make sure Metro bundler is running
2. Restart the app:
   ```powershell
   adb shell am force-stop com.cipherchatmobile
   npx react-native run-android
   ```

### Error: "Execution failed for task ':app:installDebug'"

1. Check device connection: `adb devices`
2. Ensure USB debugging is enabled
3. Try: `adb kill-server && adb start-server`

### App crashes on launch

1. Check Metro bundler logs for errors
2. View Android logs:
   ```powershell
   adb logcat *:E
   ```

### Build fails with Gradle errors

1. Clean the build:
   ```powershell
   cd android
   .\gradlew clean
   cd ..
   ```

2. Rebuild:
   ```powershell
   npx react-native run-android
   ```

---

## Development Workflow

### Making Changes

1. Edit files in `apps/mobile/src/`
2. Save the file
3. Press `R` twice in the terminal (or shake device) to reload

### Enable Fast Refresh

Fast Refresh is enabled by default. Changes appear instantly without full reload.

### Debug Menu

- **Physical Device**: Shake the device
- **Emulator**: Press `Ctrl+M` (Windows) or `Cmd+M` (Mac)

From debug menu you can:
- Enable/disable Fast Refresh
- Start/stop Remote JS Debugging
- Show Performance Monitor
- Show Inspector

---

## Next Steps

Once the app runs successfully on your device:

1. ✅ **You're ready for Phase 2 development** (UI and local storage)
2. The crypto module is registered but partially implemented (Ed25519/X25519 pending)
3. AES-256-GCM encryption/decryption works via Android's crypto APIs
4. Full libsodium integration can be added later for production

---

## Quick Reference

**Build and run:**
```powershell
npx react-native run-android
```

**Start Metro bundler:**
```powershell
npx react-native start
```

**Check connected devices:**
```powershell
adb devices
```

**View logs:**
```powershell
adb logcat
```

**Reload app:**
Press `R` twice in Metro terminal

**Clean build:**
```powershell
cd android && .\gradlew clean && cd ..
```

---

## Important Notes

⚠️ **Native Module Status:**
- AES-256-GCM encryption: ✅ Working (Android APIs)
- Ed25519 signing: ⚠️ Not yet implemented (returns "NOT_IMPLEMENTED")
- X25519 key exchange: ⚠️ Not yet implemented
- HKDF: ⚠️ Not yet implemented

For full cryptographic functionality, you'll need to implement libsodium via JNI (Phase 1 completion requirement).

For now, you can:
- Run the app on Android
- Test the UI and navigation (Phase 2)
- Test basic encryption/decryption with AES-GCM
- Implement UI features while crypto is being completed
