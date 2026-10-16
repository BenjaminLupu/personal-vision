# Installing PersonalVision on a Mac

**Version 0.1.9** — for Macs with an Apple chip (M1, M2, M3…). It does **not** run on Intel Macs.

The application is **not signed by Apple**, so macOS asks for your permission the first time. Nothing else needs to be installed, and the program never needs the internet.

## What is in this folder

| File | What it is |
|---|---|
| `PersonalVision - 0.1.9 (Mac).dmg` | The installer: a disk image that contains the application. **Use this one.** |
| `PersonalVision - 0.1.9 (Mac).zip` | The same application, zipped, if you prefer not to use the disk image. |

## Install

1. Double-click **`PersonalVision - 0.1.9 (Mac).dmg`**. A window opens with the PersonalVision icon.
2. **Drag PersonalVision onto the Applications folder** (shown in the same window).
3. Eject the disk image (right-click it on the desktop or in the Finder sidebar › Eject).

*Using the zip instead:* double-click the `.zip` to unzip it, then drag `PersonalVision` into **Applications**.

## First launch

macOS blocks applications that are not signed. Do this **once**:

1. Open **Applications**, **right-click** (or Control-click) **PersonalVision**, choose **Open**.
2. In the warning window, click **Open** again.

From then on it opens with a normal double-click.

If macOS does not offer the **Open** button, go to **System Settings › Privacy & Security**, scroll down to the message about PersonalVision and click **Open Anyway**.

If macOS says the application is **"damaged"** (this can happen with a file that came through a download), open **Terminal** and run this line, then try again:

```
xattr -dr com.apple.quarantine /Applications/PersonalVision.app
```

## Using it

- **Open your project**: menu (the eye logo at the top left) › **Open**, and choose the project folder — for example the one in your OneDrive.
- **Shortcuts**: use **Cmd** where this guide says Ctrl: Cmd+S (save), Cmd+O (open), Cmd+F (find), Cmd+Alt+M (comment), Cmd+Alt+N (notes), Cmd+Alt+R (go to the marker).
- **Your settings** (name, language, zoom) belong to this Mac; set them again in the menu › **Settings**.
- **Several computers**: the same project can be opened on the PC and on the Mac through OneDrive. Let OneDrive finish synchronising before switching computers, and avoid editing the same chapter on both at once.
- **Claude**: import the skill again in Claude Desktop on the Mac (PersonalVision's **Claude** tab › **Save the skill for Claude Desktop…**).

The full description of the program is in [`USER-GUIDE.md`](https://github.com/BenjaminLupu/personal-vision/blob/main/docs/USER-GUIDE.md).

## Good to know

- This is a **test build**, as on Windows: work on a copy of your project until you trust it.
- The Mac version has been tried only briefly (on 7 October 2026, with an earlier version). If something looks wrong, note what you did and tell me.
