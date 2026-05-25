# Creating Icons for Browser Extension

The browser extension needs icon files. Here are your options:

## Option 1: Use Online Icon Generators

Visit these sites to create icons:
- [Icon Generator](https://icon.kitchen/)
- [Favicon Generator](https://favicon.io/)

Create icons with these sizes:
- 16x16 (icon16.png)
- 48x48 (icon48.png)  
- 128x128 (icon128.png)
- 48x48 disabled state (icon48-disabled.png) - use gray color

## Option 2: Use ImageMagick (Command Line)

If you have ImageMagick installed:

```bash
# Blue icons
convert -size 16x16 xc:#2196F3 -pointsize 10 -fill white -gravity center -annotate +0+0 "K" icon16.png
convert -size 48x48 xc:#2196F3 -pointsize 30 -fill white -gravity center -annotate +0+0 "K8s" icon48.png
convert -size 128x128 xc:#2196F3 -pointsize 80 -fill white -gravity center -annotate +0+0 "K8s" icon128.png

# Gray icon for disabled state
convert -size 48x48 xc:#999999 -pointsize 30 -fill white -gravity center -annotate +0+0 "K8s" icon48-disabled.png
```

## Option 3: Use Figma/Sketch/Design Tool

Design your own icons with:
- Kubernetes blue (#2196F3)
- Simple "K8s" or "🔄" symbol
- Export as PNG at required sizes

## Option 4: Simple Placeholders (Quick Start)

For testing, create simple colored squares:

```bash
convert -size 16x16 xc:#2196F3 icon16.png
convert -size 48x48 xc:#2196F3 icon48.png
convert -size 128x128 xc:#2196F3 icon128.png
convert -size 48x48 xc:#999999 icon48-disabled.png
```

## Required Files

Place these in `browser-extension/icons/`:
- icon16.png
- icon48.png
- icon128.png
- icon48-disabled.png

The extension won't load without at least one of these icons!
