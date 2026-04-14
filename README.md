# chrome-home

## Start Server

```sh
cp /Users/brandonpieczka/repos/chrome-home/launchd/com.chrome-home.plist ~/Library/LaunchAgents/com.chrome-home.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.chrome-home.plist
```

## Stop Server

```sh
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.chrome-home.plist
rm ~/Library/LaunchAgents/com.chrome-home.plist
```
