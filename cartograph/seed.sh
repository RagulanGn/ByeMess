#!/bin/bash
rm -rf /tmp/messy && mkdir -p /tmp/messy/{Downloads,"New folder",stuff}
cd /tmp/messy
cat > "meeting notes jan.md" <<'EOF'
# Kickoff
Roadmap: [see here](roadmap final v2.md)
Budget: [xlsx](Downloads/budget(3).xlsx)
EOF
cat > "roadmap final v2.md" <<'EOF'
# Roadmap
Back to [notes](meeting notes jan.md). Research in [stuff/paper.md](stuff/paper.md).
EOF
cat > stuff/paper.md <<'EOF'
# Attention notes
Referenced by [the roadmap](../roadmap final v2.md).
EOF
echo "x" > "Downloads/budget(3).xlsx"
echo "print(1)" > "Downloads/untitled.py"
echo "print(1)" > "stuff/untitled (copy).py"
touch "Screenshot 2025-11-03 at 14.22.51.png" "New folder/IMG_4471.jpg" "Downloads/installer.dmg"
