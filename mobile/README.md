# Frontend

React Native + Expo Router + TypeScript + Zustand + Axios

## Run frontend

```bash
npm install
npx expo start

# Run and clear Metro cache
npx expo start -c
```

## Android emulator

```bash
# Add Android tools to PATH (if needed)
echo $ANDROID_HOME
export ANDROID_HOME=$HOME/Android/Sdk
export PATH=$PATH:$ANDROID_HOME/platform-tools

# Check connected devices
adb devices

# Run with emulator
REACT_NATIVE_PACKAGER_HOSTNAME=localhost npx expo start
```

### Alternative connection

```bash
# Once per emulator session
adb reverse tcp:8081 tcp:8081
adb reverse tcp:19000 tcp:19000
adb reverse tcp:19001 tcp:19001

# Start Metro
npx expo start --localhost -c
```

## Code checks

```bash
# TypeScript
npx tsc --noEmit

# Lint
npm run lint
```

## Other useful commands

```bash
# Check React Native logs
adb logcat '*:S' ReactNative:V ReactNativeJS:V

# Dark mode
adb shell "cmd uimode night yes"

# Light mode
adb shell "cmd uimode night no"

# Restart ADB
adb kill-server
adb start-server

# Reset Expo Go (deletes local app data)
adb shell pm clear host.exp.exponent
```

## Testing

Unit tests use Jest with the Expo preset.

Tests are located in `tests/` and organized by feature.
Test files follow the `*.test.ts` naming convention.

```bash
npm test
npm run test:watch
```

### Code quality

```bash
npx tsc --noEmit
npm run lint
```