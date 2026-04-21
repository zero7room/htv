export type ExportConfig = {
  entry: string;
  output: string;
  width: number;
  height: number;
  fps: number;
  startSelector: string;
  timeout: number;
  chromePath?: string;
  keepArtifacts: boolean;
};
