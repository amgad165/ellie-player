# Fills LG's UX scenario template (needs PowerPoint).   powershell -ExecutionPolicy Bypass -File tools/make-ux-doc.ps1 [-Preview folder]
param([string]$Preview = '')
$ErrorActionPreference = 'Stop'
$store = Join-Path (Split-Path $PSScriptRoot) 'store'
$ver = (Get-Content (Join-Path $store '..\src\appinfo.json') -Raw | ConvertFrom-Json).version
$out = Join-Path $store "ElliePlayer_UX_Scenario_$ver.ppt"
$today = Get-Date
$wasOpen = @(Get-Process POWERPNT -ErrorAction SilentlyContinue).Count
$app = New-Object -ComObject PowerPoint.Application
$p = $app.Presentations.Open((Join-Path $store 'ux_scenario_document_4.3.ppt'), -1, 0, 0)

function Set-Cell($table, $r, $c, $text, $size) { $t = $table.Cell($r, $c).Shape.TextFrame.TextRange; $t.Text = $text; if ($size) { $t.Font.Size = $size } }
function Get-Table($slide) { foreach ($s in $slide.Shapes) { if ($s.HasTable) { return $s } } }

# one page: picture with numbers on the left, their meaning on the right, details below
function Set-Page($slide, $title, $menu, $picture, $marks, $detail) {
  $keep = Get-Table $slide
  for ($i = $slide.Shapes.Count; $i -ge 1; $i--) {
    $s = $slide.Shapes.Item($i)
    if ($s.Name -eq $keep.Name) { continue }
    if ($s.Top -lt 20 -and $s.Width -gt 500) { $s.TextFrame.TextRange.Text = $title; continue }
    $s.Delete()
  }
  $m = $slide.Shapes.AddTextbox(1, 10, 49, 550, 24); $m.TextFrame.TextRange.Text = $menu; $m.TextFrame.TextRange.Font.Size = 14; $m.TextFrame.TextRange.Font.Bold = -1
  $null = $slide.Shapes.AddPicture((Join-Path $store $picture), 0, -1, 15, 76, 545, 306.6)
  $k = 545 / 1920; $n = 0
  if (-not $marks.Count) { $keep.Delete() } else { $t = $keep.Table }
  while ($marks.Count -and $t.Rows.Count -lt $marks.Count + 1) { $null = $t.Rows.Add() }
  while ($marks.Count -and $t.Rows.Count -gt $marks.Count + 1) { $t.Rows.Item($t.Rows.Count).Delete() }
  foreach ($x in $marks) {
    $n++
    $o = $slide.Shapes.AddShape(9, 15 + $x[0] * $k - 9, 76 + $x[1] * $k - 9, 18, 18)
    $o.Fill.ForeColor.RGB = 0x2020D0; $o.Line.ForeColor.RGB = 0xFFFFFF
    $f = $o.TextFrame; $f.MarginLeft = 0; $f.MarginRight = 0; $f.MarginTop = 0; $f.MarginBottom = 0; $f.WordWrap = 0
    $f.TextRange.Text = "$n"; $f.TextRange.Font.Size = 11; $f.TextRange.Font.Bold = -1; $f.TextRange.Font.Color.RGB = 0xFFFFFF; $f.TextRange.ParagraphFormat.Alignment = 2
    Set-Cell $t ($n + 1) 1 "$n" 10; Set-Cell $t ($n + 1) 2 $x[2] 10
  }
  $d = $slide.Shapes.AddTextbox(1, 10, 392, 760, 100); $d.TextFrame.TextRange.Text = $detail; $d.TextFrame.TextRange.Font.Size = 11
}

# cover, basic information, history
$s = $p.Slides.Item(1); $s.Shapes.Item(1).TextFrame.TextRange.Text = 'Ellie Pro Player'
$t = (Get-Table $s).Table; Set-Cell $t 1 2 $today.ToString('yyyy / MM / dd'); Set-Cell $t 2 2 $ver; Set-Cell $t 3 2 "Name: AmgadTech`rE-mail address: amgad.mourad18@gmail.com"
$t = (Get-Table $p.Slides.Item(3)).Table
$info = 'Ellie Pro Player', 'Entertainment', 'Web (packaged .ipk)', '1920*1080', 'EG', 'English, Arabic', 'No', 'webOS (4.0 and newer)', 'Not Applicable', 'Not Applicable', 'Not Applicable', 'Not Applicable (packaged app)', 'Not Applicable (test playlist: see 4. Detailed Login Information)', 'webOS'
for ($i = 0; $i -lt $info.Count; $i++) { Set-Cell $t ($i + 2) 3 $info[$i] 9 }
$t = (Get-Table $p.Slides.Item(4)).Table; Set-Cell $t 2 2 $today.ToString('dd.MM.yyyy'); Set-Cell $t 2 3 $ver; Set-Cell $t 2 5 "New version $ver. The app was called Ellie Player before."

# sub pages first: copies of slide 11, so the numbers of the slides before it stay the same
$sub = '6. Sub Page Description'
$subs = @(
  @{ m = '1. Movies (Series is the same)'; f = 'screenshots\2-movies.png'; k = @(@(50, 281, 'Categories, with the number of titles'), @(446, 245, 'Titles. OK opens the details page')); d = "RIGHT moves from the categories to the titles. BACK goes to the categories, then Home.`rLive TV has the same layout: categories, channels, and the TV guide of the selected channel. OK plays a channel, the yellow key adds a favorite." },
  @{ m = '2. Details'; f = 'screenshots\3-details.png'; k = @(@(55, 928, 'Play. After watching a part: Resume and Play from start'), @(305, 880, 'Favorite: adds or removes the title')); d = 'Series also show seasons and episodes. BACK returns to the list.' },
  @{ m = '3. Player: movie or episode'; f = 'screenshots\4-player.png'; k = @(); d = "OK: pause / play. LEFT / RIGHT: 10 seconds back / forward, hold to go faster. UP: go to a time. DOWN: moves to the buttons. BACK: hides the bar; without the bar it closes the player.`rButtons: From start, 10 seconds back, pause / play, 10 seconds forward, Subtitles (also searches OpenSubtitles.com for Arabic and English subtitles), Options (picture size, audio, sleep timer and more). Episodes also have previous / next episode and the episode list.`rThe position is saved, so the movie can be resumed from Home or the details page." },
  @{ m = '4. Player: live TV'; f = 'ux-pictures\player-live.png'; k = @(@(60, 85, 'Back: closes the player'), @(55, 828, 'Number and name of the channel, and the current program when a TV guide exists'), @(55, 972, 'Opens the channel list'), @(330, 928, 'Adds or removes the favorite')); d = "OK: channel list. UP / DOWN or CH+ / CH-: change channel. LEFT: recent channels. RIGHT: options. Number keys: go to a channel, 0: last channel. Yellow key: favorite. BACK: hides the bar; without the bar it closes the player." },
  @{ m = '5. Channel list over the video'; f = 'ux-pictures\channel-list.png'; k = @(@(45, 165, 'The channel that is playing'), @(45, 250, 'Another channel. OK plays it')); d = "UP / DOWN: move in the list. OK: watch the channel. Yellow key: favorite. BACK: closes the list." },
  @{ m = '6. Connection problems'; f = 'ux-pictures\player-error.png'; k = @(); d = "The player reconnects by itself, and a movie continues from the same place. If this fails, the page explains the problem and offers Try again, Choose another channel (live TV) and Back." },
  @{ m = '7. My PC (optional)'; f = 'ux-pictures\my-pc-setup.png'; k = @(@(58, 300, 'The three steps to connect a PC'), @(1025, 415, 'PCs found in the home network. OK asks for the 6-digit code'), @(1025, 531, 'Searches again'), @(1322, 485, 'Enter the address of the PC by hand')); d = "My PC plays the user's own videos from the user's own Windows PC in the same home network. It needs the free program Ellie for PC (https://amgad165.github.io/ellie/).`rWithout that program no PC is found and this page stays open. All other parts of the app work without it." },
  @{ m = '8. My PC: connected'; f = 'screenshots\8-my-pc.png'; k = @(@(50, 281, 'Folders shared by the PC'), @(465, 240, 'Videos. OK plays the video')); d = 'Videos play in the same player as movies. Subtitle files (.srt, .vtt) stored next to the video can be chosen with the Subtitles button. Settings > My PC > Disconnect removes the connection.' },
  @{ m = '9. Search'; f = 'screenshots\5-search.png'; k = @(@(55, 195, 'Search field. OK opens the TV keyboard'), @(55, 297, 'Keyboard on the screen, English or Arabic'), @(860, 245, 'Results, found while typing')); d = 'RIGHT moves from the keyboard to the results. BACK returns to the previous page.' },
  @{ m = '10. Settings'; f = 'screenshots\6-settings.png'; k = @(@(55, 288, 'Switch playlist, reload it, or clear the history'), @(55, 383, 'Colors and layout (next page)'), @(55, 490, 'Format of live channels'), @(55, 597, 'Adult categories: hidden, or shown after the PIN'), @(55, 704, 'Optional sign-in at OpenSubtitles.com, for more downloads a day'), @(55, 846, 'Language: English or Arabic'), @(55, 941, 'About the app, and the privacy policy')); d = 'Adult categories are hidden by default. Choosing Shown asks for a 4-digit PIN. The PIN is created on first use.' },
  @{ m = '11. Appearance: colors and layout'; f = 'screenshots\9-appearance.png'; k = @(); d = "Settings > Appearance > Change. OK on a color or a layout uses it at once.`rLayouts: Cinema (standard, shown in this document), Classic (menu at the side and lists of names) and Simple (a few large buttons). They show the same content.`rFrom December 20 to January 7 the Christmas colors are used by themselves, until the user picks another color. The pictures in this document show the standard colors." }
)
$base = $p.Slides.Item(11)
for ($i = 1; $i -lt $subs.Count; $i++) { $null = $base.Duplicate() }
for ($i = 0; $i -lt $subs.Count; $i++) { $x = $subs[$i]; Set-Page $p.Slides.Item(11 + $i) $sub $x.m $x.f $x.k $x.d }

# login, start page, main page
$s = $p.Slides.Item(6); $tab = (Get-Table $s).Table
Set-Page $p.Slides.Item(7) '5. Main Page Description' '1. Start Page: Add your playlist' 'screenshots\7-add-playlist.png' @(
  @(905, 310, 'Type of playlist: Xtream Codes or M3U link. My PC needs no playlist'), @(905, 458, 'Text fields. OK opens the keyboard'), @(905, 885, 'Save and connect: checks the playlist and opens Home'), @(1330, 838, 'Try the demo: opens a playlist with free test videos'), @(1515, 838, 'Cancel: previous page'), @(1720, 838, 'Privacy policy')) 'This page opens on first start. Ellie Pro Player is a neutral player: it contains no channels, movies or playlists. The user adds their own playlist. Try the demo opens a public playlist with free test videos, so the app can be tried without one.'
Set-Page $p.Slides.Item(8) '5. Main Page Description' '2. Main Page: Home' 'screenshots\1-home.png' @(
  @(420, 80, 'Menu: Home, Live TV, Movies, Series, My PC. The same on every main page'), @(1606, 145, 'Search'), @(1690, 145, 'Settings'), @(60, 558, 'Resume the last watched title'), @(476, 500, 'Details of the title'), @(60, 648, 'Continue watching: titles not finished yet'), @(60, 1050, 'More rows below: favorite channels, new movies and series')) "UP moves to the menu. On first use, 4 to 6 are replaced by Watch live TV and Browse movies.`rBACK on this page: exit popup (webOS 6 and newer) or Home launcher (webOS 5 and older)."
for ($i = $s.Shapes.Count; $i -ge 1; $i--) { $h = $s.Shapes.Item($i); if (-not $h.HasTable -and $h.Top -gt 20) { $h.Delete() } }
Set-Cell $tab 2 2 'Choose Try the demo. The test playlist opens'; Set-Cell $tab 3 2 'Or choose M3U link, enter the test link, then Save and connect'
Set-Cell $tab 5 2 'No ID or password is needed' 10; Set-Cell $tab 6 2 '-' 10; Set-Cell $tab 7 2 '-' 10
Set-Cell $tab 9 2 'Test link: https://amgad165.github.io/ellie/test.m3u' 10; Set-Cell $tab 10 2 '-' 10; Set-Cell $tab 11 2 '-' 10
$null = $s.Shapes.AddPicture((Join-Path $store 'screenshots\7-add-playlist.png'), 0, -1, 15, 76, 545, 306.6)
$n = 0
foreach ($x in @(@(1330, 838), @(1243, 312))) { $n++; $o = $s.Shapes.AddShape(9, 15 + $x[0] * 545 / 1920 - 9, 76 + $x[1] * 545 / 1920 - 9, 18, 18); $o.Fill.ForeColor.RGB = 0x2020D0; $o.Line.ForeColor.RGB = 0xFFFFFF; $f = $o.TextFrame; $f.MarginLeft = 0; $f.MarginRight = 0; $f.MarginTop = 0; $f.MarginBottom = 0; $f.WordWrap = 0; $f.TextRange.Text = "$n"; $f.TextRange.Font.Size = 11; $f.TextRange.Font.Bold = -1; $f.TextRange.Font.Color.RGB = 0xFFFFFF; $f.TextRange.ParagraphFormat.Alignment = 2 }
$d = $s.Shapes.AddTextbox(1, 10, 392, 760, 100); $d.TextFrame.TextRange.Text = "Test playlist (opened by Try the demo): https://amgad165.github.io/ellie/test.m3u`rIt contains 2 test channels and 4 open movies, free to use. There is no device limit and it does not expire.`rSeries is empty with this playlist: episodes and the TV guide need an Xtream Codes server."; $d.TextFrame.TextRange.Font.Size = 11

# not applicable pages, appendix
$last = $p.Slides.Count
foreach ($x in @(@(($last - 3), 'Not applicable. The app is free and has no paid content.'), @(($last - 2), 'Not applicable. The app has no ads.'))) {
  $s = $p.Slides.Item($x[0])
  for ($i = $s.Shapes.Count; $i -ge 1; $i--) { $h = $s.Shapes.Item($i); if ($h.Top -gt 20) { $h.Delete() } }
  $d = $s.Shapes.AddTextbox(1, 30, 79, 717, 40); $d.TextFrame.TextRange.Text = $x[1]; $d.TextFrame.TextRange.Font.Size = 16
}
$s = $p.Slides.Item($last)
foreach ($h in $s.Shapes) { if ($h.Top -gt 20) { $h.TextFrame.TextRange.Text = "Adult verification: the app has no content of its own (the optional demo opens free test videos). Categories in the user's playlist that are named as adult are hidden. To show them: Settings > Adult categories > Shown, then a 4-digit PIN. The PIN is created on first use and asked again after every app restart.`r`rMy PC: videos go straight from the user's PC to the TV inside the home network. Nothing is sent to the developer.`r`rPrivacy: the app collects no data. The playlist login stays on the TV and is sent only to the user's own provider. Only when the user searches for online subtitles, the name of the video (for My PC videos also a code computed from the file) and the optional OpenSubtitles.com account are sent to OpenSubtitles.com."; $h.TextFrame.TextRange.Font.Size = 14 } }
$p.Slides.Item($last - 1).Delete()   # second ad page
$p.Slides.Item(9).Delete(); $p.Slides.Item(9).Delete()   # optional flow chart, LG's sample sub menu

# LG's template uses a symbol font for new text boxes
foreach ($s in $p.Slides) { foreach ($h in $s.Shapes) {
  if ($h.HasTable) { for ($a = 1; $a -le $h.Table.Rows.Count; $a++) { for ($b = 1; $b -le $h.Table.Columns.Count; $b++) { $f = $h.Table.Cell($a, $b).Shape.TextFrame.TextRange.Font; $f.Name = 'Arial'; $f.NameAscii = 'Arial' } } }
  elseif ($h.HasTextFrame) { $f = $h.TextFrame.TextRange.Font; $f.Name = 'Arial'; $f.NameAscii = 'Arial'; $f.NameOther = 'Arial' }
} }
$p.SaveAs($out, 1)
if ($Preview) { $null = New-Item -ItemType Directory -Force $Preview; $p.Export($Preview, 'PNG', 780, 540) }
"$($p.Slides.Count) pages: $out"
$p.Close(); if ($wasOpen -eq 0) { $app.Quit() }
