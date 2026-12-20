// Native WebM looping can stall on WebKit at the last frame without an ended
// event. Leave `loop` off and call this from the player's ended handler.
export function replayVideo(video) {
    video.currentTime = 0;
    return video.play();
}
