# LG review

## State on 2026-12-28
- The owner cancelled the review of 1.0.2 (it still said QA Request).
- The request in Seller Lounge holds **1.6.0**: both packages, new name, icon, six pictures, English and Arabic texts, version, UX document and note for the testers.
- Service Info > Shared Data is **Yes / Etc.**, because the online subtitle search sends the video name to OpenSubtitles.com.
- The website shows the new name and Ellie for PC 1.1.1.
- **The owner submitted 1.6.0 on 2026-12-28.** Status right after: **App Packaging Request**.
- Self-check list: the draft first held the answers given for 1.0.2. Numbers 41 (change language) and 44 (full/original screen) were N/A there,
  although 1.6.0 has both functions. The owner handled the list; what was finally sent was not checked by Claude.
- 1.6.0 was not tested on a real TV before this.

## What was submitted before (cancelled)
- Ellie Player **1.0.2**, on **2026-12-24**, for **4K TVs in Egypt only**. App id `com.ellieplayer.app`, seller AmgadTech.
- Full HD TVs are not included. **1.6.0** adds them; it is ready in this repository but not uploaded.

## When LG replies
LG's Seller Lounge FAQ says the review takes **2 to 3 weeks on average**, and longer when there are many requests.
That is about **January 7 to 14, 2027**. If nothing has happened by January 20, ask in Seller Lounge > **1:1 Q&A**.

Look at the [app list](https://seller.lgappstv.com/seller/appmgmt/application/appInfo/RetrieveApplicationList.lge) and at the e-mail
(also spam) of the LG account:

| Status | Meaning |
|---|---|
| QA Request | Waiting for LG to start. You can still cancel with **Request Cancel** |
| QA Processing | LG is testing. Cancel only by asking in 1:1 Q&A |
| QA Approved | Passed |
| QA Rejected | Not passed. LG lists the reasons |

While it is in review: keep the public repository `amgad165/ellie` online and unchanged. It holds the demo list and the privacy page.

## If approved
1. Check that the app shows in the LG store on a 4K TV in Egypt.
2. Send 1.6.0 with both packages (steps below).

## If rejected
1. Read every reason in Seller Lounge (Defect Info).
2. Fix **all** of them in 1.6.0 before sending it.
   LG blocks the app for **three months** after five rejections in a row, or when the same problems are sent a third time.

## Send 1.6.0
1. `npm test`, then `npm run package`. It makes two files in `out/`:
   - `com.ellieplayer.app_1.6.0_uhd_1920x1080.ipk` for 4K TVs
   - `com.ellieplayer.app_1.6.0_fhd_1280x720.ipk` for Full HD TVs
2. Remake the UX document for 1.6.0: `tools/make-ux-doc.ps1` (needs PowerPoint).
3. In Seller Lounge: File Upload (**Modify** for the 4K file, add the Full HD file), Service Info (version 1.6.0), Test Info (new document).
4. Fill the Self-check list again; LG clears it when the version changes. Use real TV results, not the **All Pass** button.
   - N/A in 1.0.2: 4, 18, 19, 23, 24, 25, 34, 35, 39, 41, 44, 52
   - Number 23 (adult content): the app and the demo contain none, so N/A was chosen. The app does have a **parental PIN** for adult categories
     in the user's own playlist (Settings). If LG asks, describe the PIN. Decide again for 1.6.0 whether Pass with a comment fits better.
5. SUBMIT, agree to the terms, CONFIRM, then **OK** on "Do you want to request QA?". Do this in normal Chrome or Edge: Claude's browser panel
   always answers No to that question.

## Still to check
- The name "Ellie Player": search "Ellie" in the LG store and in trademark records
- The country of the LG account should be Egypt (the site showed GB)
