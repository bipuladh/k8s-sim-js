#!/bin/bash

# Create simple PNG icons using ImageMagick (if available) or Python PIL
# If neither is available, we'll create a simple colored square

# Try ImageMagick first
if command -v convert &> /dev/null; then
    echo "Using ImageMagick to create icons..."
    # Create a blue circle with K8s-like design
    convert -size 16x16 xc:none -fill "#326CE5" -draw "circle 8,8 8,1" icon16.png
    convert -size 48x48 xc:none -fill "#326CE5" -draw "circle 24,24 24,2" icon48.png
    convert -size 128x128 xc:none -fill "#326CE5" -draw "circle 64,64 64,4" icon128.png
    echo "Icons created successfully!"
elif command -v python3 &> /dev/null; then
    echo "Using Python to create icons..."
    python3 << 'PYTHON'
from PIL import Image, ImageDraw
import sys

def create_icon(size, filename):
    # Create image with transparent background
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)
    
    # Draw blue circle (Kubernetes blue)
    margin = 2
    draw.ellipse([margin, margin, size-margin, size-margin], 
                 fill=(50, 108, 229, 255))
    
    # Save
    img.save(filename, 'PNG')
    print(f"Created {filename}")

try:
    create_icon(16, 'icon16.png')
    create_icon(48, 'icon48.png')
    create_icon(128, 'icon128.png')
    print("Icons created successfully!")
except Exception as e:
    print(f"Error: {e}")
    sys.exit(1)
PYTHON
else
    echo "Neither ImageMagick nor Python PIL available."
    echo "Creating placeholder icons with basic shell commands..."
    # Create minimal valid PNG files
    # This creates a 1x1 transparent PNG
    for size in 16 48 128; do
        printf '\x89\x50\x4e\x47\x0d\x0a\x1a\x0a\x00\x00\x00\x0d\x49\x48\x44\x52\x00\x00\x00\x01\x00\x00\x00\x01\x08\x06\x00\x00\x00\x1f\x15\xc4\x89\x00\x00\x00\x0a\x49\x44\x41\x54\x78\x9c\x63\x00\x01\x00\x00\x05\x00\x01\x0d\x0a\x2d\xb4\x00\x00\x00\x00\x49\x45\x4e\x44\xae\x42\x60\x82' > "icon${size}.png"
        echo "Created icon${size}.png (placeholder)"
    done
fi

ls -lh icon*.png
