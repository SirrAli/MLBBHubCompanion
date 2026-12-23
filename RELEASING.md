# Releasing the app

Every push to `main` publishes the current `versionName` on the
[Releases page](https://github.com/SirrAli/MLBBHubCompanion/releases), signed with a
private key that exists only in GitHub Actions secrets and in your own backup.
If that version is already released, nothing happens.

To publish a new version, raise both `versionCode` and `versionName` in `app/build.gradle.kts`.
Only changes to Kotlin code, the pictures inside the app or the Android setup need this. Data and engine changes
reach phones without a new APK.

The APK under **Actions > Build MLBBHub APK & Daily Sync** is a test build signed with a
temporary key. Install the one from Releases instead.

## One-time setup (Windows)

The previous key and its password were public in this repository, so it must not be reused.
Android only accepts updates signed with the same key, so **everyone uninstalls the old app
and installs the new one once**. Uninstalling clears the app's saved data on that phone.

1. On your own personal PC, open PowerShell, paste this and press Enter:

   ```powershell
   iwr -UseBasicParsing https://raw.githubusercontent.com/SirrAli/MLBBHubCompanion/main/scripts/windows/setup-signing-key.ps1 -OutFile "$HOME\setup-mlbb-key.ps1"
   powershell -NoProfile -ExecutionPolicy Bypass -File "$HOME\setup-mlbb-key.ps1"
   ```

   It installs Java if needed, asks you for a new password, creates `mlbb-release.jks` in your
   user folder, and copies each value for the two GitHub secrets, so nothing has to be typed on
   GitHub. It is safe to run again: an existing key is never replaced.

2. Keep a copy of `mlbb-release.jks` off that PC, and write the password down somewhere private.
   If you lose either one, everyone has to reinstall again. Never upload the file to GitHub.

3. Open [Publish release](https://github.com/SirrAli/MLBBHubCompanion/actions/workflows/release.yml),
   choose **Run workflow** on `main`, and wait for it to finish.

4. On the phone, uninstall the old app, then install the APK from the Releases page.

| Secret | Value |
| --- | --- |
| `MLBB_KEYSTORE_BASE64` | the key file, as Base64 text |
| `MLBB_KEYSTORE_PASSWORD` | the password of the key |
