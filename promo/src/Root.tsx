import { Composition } from "remotion";
import { Film } from "./Film";
import { Meme, MEME_FRAMES } from "./Meme";
import { Trailer } from "./Trailer";

export const Root = () => (
  <>
    <Composition id="Trailer" component={Trailer} width={1080} height={1920} fps={30} durationInFrames={450} />
    <Composition id="Film" component={Film} width={1920} height={1080} fps={30} durationInFrames={2580} />
    <Composition id="Meme" component={Meme} width={1080} height={1920} fps={30} durationInFrames={MEME_FRAMES} />
  </>
);
