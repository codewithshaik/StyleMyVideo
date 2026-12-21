import React from 'react';
import {Composition, type CalculateMetadataFunction} from 'remotion';
import {SceneGraphPlayer} from '../scene-graph/SceneGraphPlayer';
import {ASPECT_RATIOS, type SceneGraph} from '../scene-graph/types';
import {demoAdTimeline, demoTimeline} from '../scene-graph/demo';

type Props = {timeline: SceneGraph};

const fromTimeline: CalculateMetadataFunction<Props> = ({props}) => ({
  fps: props.timeline.fps,
  durationInFrames: props.timeline.durationInFrames,
});

const Player: React.FC<Props> = ({timeline}) => <SceneGraphPlayer timeline={timeline} />;

/** One composition per aspect ratio; the same scene-graph feeds all of them. */
export const Root: React.FC = () => (
  <>
    {Object.entries(ASPECT_RATIOS).map(([ratio, size]) => (
      <React.Fragment key={ratio}>
        <Composition id={`Job-${ratio}`} component={Player} width={size.width} height={size.height}
          fps={30} durationInFrames={150} defaultProps={{timeline: demoTimeline}} calculateMetadata={fromTimeline} />
        <Composition id={`Demo-${ratio}`} component={Player} width={size.width} height={size.height}
          fps={30} durationInFrames={150} defaultProps={{timeline: demoTimeline}} calculateMetadata={fromTimeline} />
        <Composition id={`DemoAd-${ratio}`} component={Player} width={size.width} height={size.height}
          fps={30} durationInFrames={150} defaultProps={{timeline: demoAdTimeline}} calculateMetadata={fromTimeline} />
      </React.Fragment>
    ))}
  </>
);
