export type ScannedFile = { path: string; name: string; ext: string; size: number; snippet: string | null };
export type GraphNode = { id: string; label: string; summary: string; cluster: string };
export type GraphEdge = { source: string; target: string; label: string };
export type MoveOp = { from: string; to: string; reason: string };
export type AnalysisResult = { nodes: GraphNode[]; edges: GraphEdge[]; moves: MoveOp[] };
export type ScanResponse = { files: ScannedFile[] } | { error: string };
export type ApplyResponse = { applied: number; errors: string[] };

export interface LLMProvider {
  name: string;
  analyze(files: ScannedFile[]): Promise<AnalysisResult>;
}