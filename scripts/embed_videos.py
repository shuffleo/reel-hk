#!/usr/bin/env python3
"""
Video Embedding Pipeline for 3D Latent-Space Visualization
Processes videos from source_videos/ → normalized videos + embeddings + coordinates
"""

# Standard library imports
import hashlib
import json
import logging
import os
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

# Third-party imports
import numpy as np  # type: ignore
import torch  # type: ignore
import yaml
from PIL import Image
from tqdm import tqdm
from sklearn.manifold import TSNE
import umap


# Setup logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Load configuration
with open('scripts/config.yaml', 'r') as f:
    config = yaml.safe_load(f)

def load_clip() -> Tuple[Any, Any, str]:
    """Load CLIP model"""
    try:
        import clip
        import torch
        print("Loading CLIP model...")
        device = "cuda" if torch.cuda.is_available() else "cpu"
        model, preprocess = clip.load("ViT-L/14", device=device)
        return model, preprocess, device
    except ImportError:
        print("Error: Could not import CLIP. Please install: pip install git+https://github.com/openai/CLIP.git")
        sys.exit(1)

def get_video_info(video_path: Union[str, Path]) -> Optional[Dict[str, Any]]:
    """Extract video information using ffprobe"""
    try:
        cmd = [
            'ffprobe', '-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams',
            str(video_path)
        ]
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        return json.loads(result.stdout)
    except (subprocess.CalledProcessError, json.JSONDecodeError, FileNotFoundError):
        return None

def extract_thumbnail(video_path: Union[str, Path], output_path: Union[str, Path], timestamp: str = "00:00:01") -> bool:
    """Extract a thumbnail from video at specified timestamp"""
    try:
        cmd = [
            'ffmpeg', '-i', str(video_path), '-ss', timestamp, '-vframes', '1',
            '-f', 'image2', '-y', str(output_path)
        ]
        subprocess.run(cmd, capture_output=True, check=True)
        return True
    except (subprocess.CalledProcessError, FileNotFoundError):
        return False

def normalize_video(input_path: Union[str, Path], output_path: Union[str, Path]) -> bool:
    """Normalize video to standard format"""
    try:
        cmd = [
            'ffmpeg', '-i', str(input_path),
            '-c:v', 'libx264', '-preset', 'fast', '-crf', '23',
            '-c:a', 'aac', '-b:a', '128k',
            '-vf', f"scale={config['video']['width']}:{config['video']['height']}:force_original_aspect_ratio=decrease,pad={config['video']['width']}:{config['video']['height']}:(ow-iw)/2:(oh-ih)/2",
            '-r', str(config['video']['fps']), '-y', str(output_path)
        ]
        subprocess.run(cmd, capture_output=True, check=True)
        return True
    except (subprocess.CalledProcessError, FileNotFoundError):
        return False

def compute_embeddings(image_paths: List[Union[str, Path]], model: Any, preprocess: Any, device: str) -> np.ndarray:
    """Compute CLIP embeddings for images"""
    embeddings = []
    
    for img_path in image_paths:
        try:
            image = Image.open(img_path).convert('RGB')
            image_tensor = preprocess(image).unsqueeze(0).to(device)
            
            with torch.no_grad():
                embedding = model.encode_image(image_tensor)
                embedding = embedding / embedding.norm(dim=-1, keepdim=True)
                embeddings.append(embedding.cpu().numpy().flatten())
        except Exception as e:
            print(f"Error processing {img_path}: {e}")
            # Use zero embedding as fallback
            embeddings.append(np.zeros(768))
    
    return np.array(embeddings)

def apply_dimensionality_reduction(embeddings: np.ndarray, method: str = 'tsne') -> np.ndarray:
    """Apply dimensionality reduction"""
    if method == 'tsne':
        reducer = TSNE(n_components=3, random_state=42, perplexity=min(30, len(embeddings)-1))
    elif method == 'umap':
        if umap is None:
            raise ImportError("UMAP is not installed. Please install with 'pip install umap-learn'")
        reducer = umap.UMAP(n_components=3, random_state=42)
    else:
        raise ValueError(f"Unknown method: {method}")
    return reducer.fit_transform(embeddings)

def scan_videos(base_path: Union[str, Path]) -> List[Dict[str, Any]]:
    """Scan for videos while preserving folder structure"""
    videos = []
    base_path = Path(base_path)
    
    for category_dir in base_path.iterdir():
        if not category_dir.is_dir() or category_dir.name.startswith('.'):
            continue
        
        category = category_dir.name
        
        for label_dir in category_dir.iterdir():
            if not label_dir.is_dir() or label_dir.name.startswith('.'):
                continue
            
            label = label_dir.name
            
            # Look for videos in subfolders (AI/Human) or directly in label folder
            video_dirs = []
            
            # Check for AI/Human subfolders
            for subfolder in ['AI', 'Human']:
                subfolder_path = label_dir / subfolder
                if subfolder_path.exists() and subfolder_path.is_dir():
                    video_dirs.append((subfolder_path, subfolder))
            
            # If no AI/Human folders, use the label folder directly
            if not video_dirs:
                video_dirs.append((label_dir, 'direct'))
            
            for video_dir, source_type in video_dirs:
                for video_file in video_dir.iterdir():
                    if video_file.suffix.lower() in config['processing']['video_extensions']:
                        # Calculate relative path from project root
                        relative_path = video_file.relative_to(base_path.parent)
                        
                        videos.append({
                            'original_path': str(video_file),
                            'relative_path': str(relative_path),
                            'category': category,
                            'label': label,
                            'source': source_type if source_type != 'direct' else 'unknown',
                            'filename': video_file.name,
                            'title': video_file.stem
                        })
    
    return videos

def process_videos() -> None:
    """Main processing function"""
    print("🎬 Starting video processing pipeline...")
    
    # Setup paths
    script_dir = Path(__file__).parent
    project_root = script_dir.parent
    video_dir = project_root / "video"
    public_dir = project_root / "public"
    
    # Create output directory for thumbnails only
    thumbnails_output_dir = public_dir / "thumbnails"
    thumbnails_output_dir.mkdir(parents=True, exist_ok=True)
    
    # Scan for videos
    print("📁 Scanning video directories...")
    videos = scan_videos(video_dir)
    print(f"Found {len(videos)} videos")
    
    if not videos:
        print("❌ No videos found!")
        return
    
    # Load CLIP model
    model, preprocess, device = load_clip()
    
    # Process each video (generate thumbnails only)
    processed_videos = []
    thumbnail_paths = []
    
    for i, video_info in enumerate(videos):
        print(f"🎥 Processing {i+1}/{len(videos)}: {video_info['relative_path']}")
        
        # Create unique identifier based on relative path
        video_hash = hashlib.md5(video_info['relative_path'].encode()).hexdigest()[:8]
        
        # Create safe filename for thumbnail
        category_safe = video_info['category'].replace('/', '_').replace(' ', '_')
        label_safe = video_info['label'].replace('/', '_').replace(' ', '_')
        filename_safe = video_info['title'].replace('/', '_').replace(' ', '_')
        
        # Generate thumbnail path
        thumbnail_path = thumbnails_output_dir / f"{video_hash}_{category_safe}_{label_safe}_{filename_safe}.jpg"
        
        # Extract thumbnail
        if extract_thumbnail(video_info['original_path'], thumbnail_path):
            thumbnail_paths.append(str(thumbnail_path))
            processed_videos.append(video_info)
    
    # Compute embeddings
    print("🔍 Computing video embeddings...")
    embeddings = compute_embeddings(thumbnail_paths, model, preprocess, device)
    
    # Apply dimensionality reduction
    print("📊 Applying dimensionality reduction...")
    coordinates = apply_dimensionality_reduction(embeddings, method=config['embedding']['dim_reduction'])
    
    # Create metadata
    metadata = []
    for i, video_info in enumerate(processed_videos):
        metadata.append({
            'id': i,
            'title': video_info['title'],
            'category': video_info['category'],
            'label': video_info['label'],
            'source': video_info['source'],
            'path': video_info['relative_path'],
            'thumbnail': f"thumbnails/{Path(thumbnail_paths[i]).name}",
            'coordinates': coordinates[i].tolist()
        })
    
    # Save metadata
    metadata_path = public_dir / "metadata.json"
    with open(metadata_path, 'w', encoding='utf-8') as f:
        json.dump(metadata, f, ensure_ascii=False, indent=2)
    
    print(f"✅ Processing complete! Processed {len(processed_videos)} videos")
    print(f"📊 Metadata saved to: {metadata_path}")

if __name__ == "__main__":
    process_videos() 