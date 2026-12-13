# iOS simulator launch smoke

The `MobileQaLab` target renders the existing React Native `App.tsx`. The Release build embeds its JavaScript bundle, so this launch does not need Metro or the lab API. Verified with React Native 0.81.5, Node 22.17.1, CocoaPods 1.17.0, Xcode 26.3, and a booted iPhone 16e simulator running iOS 26.3. See the [actual simulator screenshot](simulator-smoke.png).

From the repository root, with Node and CocoaPods on `PATH` and the simulator already booted:

```sh
export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer
xcrun simctl list devices booted
export SIM_UDID='<booted iPhone 16e UDID>'

npm ci
export SSL_CERT_FILE=/etc/ssl/cert.pem
export ENTERPRISE_REPOSITORY=https://repo.maven.apache.org/maven2
(cd ios && pod install)

xcodebuild -workspace ios/MobileQaLab.xcworkspace -scheme MobileQaLab \
  -configuration Release -destination "platform=iOS Simulator,id=$SIM_UDID" \
  -derivedDataPath ios/DerivedData -jobs 4 CODE_SIGNING_ALLOWED=NO -quiet build

xcrun simctl install "$SIM_UDID" ios/DerivedData/Build/Products/Release-iphonesimulator/MobileQaLab.app
xcrun simctl launch "$SIM_UDID" com.mobileqalab.ios
xcrun simctl io "$SIM_UDID" screenshot /tmp/mobile-qa-lab-ios.png
```

Capture the screenshot once **Mobile QA Lab is ready** is visible. This proves only build, install, and launch on the simulator. The assignment workflow and Appium/XCUITest are not wired up for iOS.
