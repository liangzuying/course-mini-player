# 极简连播小窗

在电脑上看 `fc.yjaqpx.com` 的课程时，可以把视频放到置顶小窗里。换课时沿用同一个窗口，想只听声音时还能收成一条播放栏。

[![用油猴安装脚本 3.3](./docs/install.svg)](https://raw.githubusercontent.com/liangzuying/course-mini-player/main/course-series.user.js)

**已装油猴？** [点这里安装脚本](https://raw.githubusercontent.com/liangzuying/course-mini-player/main/course-series.user.js)，在弹出的页面点 **安装**。安装后回到课程视频页刷新一次，[按图打开小窗](#打开小窗)。

**第一次用？** 按下面三步操作。全程不用按 F12、写代码或下载整个仓库。

## 第一次安装

### 1. 给浏览器装油猴

油猴（Tampermonkey，也叫篡改猴）是用来运行这个脚本的浏览器扩展。用平时看课的浏览器，选择对应的商店。

| 浏览器 | 官方安装入口 | 打开后怎么做 |
| --- | --- | --- |
| Google Chrome | [在 Chrome 应用商店安装油猴](https://chromewebstore.google.com/detail/tampermonkey/dhdgffkkebhmkfjojejmpbldmpobfkfo?hl=zh-CN) | 点「添加至 Chrome」，再确认添加扩展程序 |
| Microsoft Edge | [在 Edge 加载项商店安装油猴](https://microsoftedge.microsoft.com/addons/detail/tampermonkey/iikmkjmpaadaobahmlepeloendndfphd?hl=zh-CN) | 点「获取」，再确认添加扩展 |

### 2. 允许油猴运行脚本

点浏览器右上角的 **拼图图标**，找到 **Tampermonkey**，点旁边的菜单，选择 **管理扩展程序**。在详情页打开 **允许用户脚本**。

找不到这个开关时，先查看 [油猴官方中文图解](https://www.tampermonkey.net/faq.php?locale=zh&q=Q209)，按对应浏览器版本操作。

### 3. 安装极简连播小窗

1. 回到本页，点击 **[安装极简连播小窗 3.3](https://raw.githubusercontent.com/liangzuying/course-mini-player/main/course-series.user.js)**。
2. 检查油猴安装页显示的脚本名是「课程播放器 · 原速自动播放与画中画」，适用网站是 `fc.yjaqpx.com`，再点 **安装**。已安装过的用户如看到「更新」，可直接更新。
3. 回到一节能播放视频的课程，等网站保存当前进度后刷新页面。**右上角出现带 3.3 的工具栏，就安装成功了。** 以后打开课程页会自动加载。

## 打开小窗

**第一步**　在课程页右上角点橙框里的 **连播小窗**。旁边的「画中画」只播放当前一节。

<img src="./docs/toolbar.png" width="535" alt="课程页右上角的 3.3 工具栏，橙框标出了连播小窗按钮">

**第二步**　页面转到「我的课程」是正常的。初次使用可以保留默认尺寸，点 **打开连播小窗**。如果视频没有开始播放，点一下小窗里的播放键。

<img src="./docs/start.png" width="496" alt="连播小窗启动面板，默认尺寸为 320 × 180，点击打开连播小窗">

播放后可以最小化浏览器，**保留「我的课程」标签页**。把鼠标移到小窗上就会显示控制按钮。上图使用模拟课程，橙框仅用于标注。

## 安装或播放遇到问题

<details>
<summary><strong>点安装后只看到一页代码，或者下载了一个文件</strong></summary>

先确认当前浏览器的油猴已启用，并完成上面的第 2 步。回到本页重新点安装链接。如果仍没有弹出安装页，可以手动安装。

1. 用电脑打开 [脚本原文](https://raw.githubusercontent.com/liangzuying/course-mini-player/main/course-series.user.js)。如果浏览器下载了文件，用记事本打开它。
2. 按 `Ctrl + A` 全选，再按 `Ctrl + C` 复制。
3. 点油猴图标 →「添加新脚本」，在编辑区按 `Ctrl + A`，再按 `Ctrl + V` 替换全部内容，最后按 `Ctrl + S` 保存。已有旧版时可以直接编辑旧脚本，只保留一份启用的脚本。
4. 回到课程视频页刷新一次。

</details>

<details>
<summary><strong>装好了，但右上角没有 3.3 工具栏</strong></summary>

- 请确认用的是安装油猴的那个浏览器和用户配置，打开的是 `fc.yjaqpx.com` 的课程视频页。登录页和课程列表页不会显示这排按钮。
- 点油猴图标，检查油猴和「课程播放器 · 原速自动播放与画中画」都已启用，且扩展有权访问当前网站。
- 再检查一次「允许用户脚本」。保存学习进度后刷新课程页。

</details>

<details>
<summary><strong>小窗打不开、没有声音，或者需要确认学习</strong></summary>

使用桌面版 Chrome 或 Edge，先在课程页面手动播放一次。小窗没有声音时，检查小窗里的扬声器按钮、浏览器标签页是否静音，以及是否处于原速。浏览器不支持连播小窗时，可以尝试「画中画」播放单节。

遇到本人确认、验证、签到或警告，请按网页提示自行处理。脚本会尝试处理普通播放结束通知，学习进度和有效学时以网站记录为准。

</details>

## 常用操作

| 想做什么 | 怎么操作 |
| --- | --- |
| 只听声音 | 点小窗右上角倒数第二个按钮。点「展开」或按 Esc 返回画面。 |
| 挑选课时 | 在课程页点「目录」，或在小窗点最右侧的设置按钮 →「本课目录」。可筛选未完成的课时。 |
| 关闭自动播放或切课 | 在小窗设置里关闭「自动播放」或「完成后下一课」。 |
| 手动调速 | 课程允许时，点「1×」拖动滑杆，靠近常用刻度会吸附。方向键每次微调 0.05×，点「应用」生效。点「原速」恢复 1×。 |

**禁止倍速的课程请保持 1×。** 滑杆范围为 0.75× 到 32×，实际速度取决于浏览器和播放器。本地 Chrome 测试最高接受 16×，高速时可能无声。新课不会自动套用上节的倍速。

## 离线预览和源码

想先看看界面，可以[下载项目压缩包](https://github.com/liangzuying/course-mini-player/archive/refs/heads/main.zip)，解压后在浏览器里打开 `preview.html`。预览使用模拟课时，不会写入学习记录。

[查看脚本源码](./course-series.user.js) · 当前版本 **3.3.0**。连播小窗依赖浏览器的 Document Picture-in-Picture 功能，窗口最小尺寸由浏览器决定。测试使用本地模拟课时，网站更新播放器或页面结构后部分功能可能需要调整。

## 数据与权限

脚本只匹配该站的课程播放页和「我的课程」页。它用油猴的 `GM_getValue` 和 `GM_setValue` 保存偏好，并在当前标签页的 `sessionStorage` 中暂存课程地址，用于切换连播小窗。反馈问题时请遮住账号、课程链接和控制台日志里的个人信息。
