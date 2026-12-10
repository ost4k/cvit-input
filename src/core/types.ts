export type Direction = 'up' | 'down' | 'left' | 'right';
export type BuiltInAction = 'navigate' | 'activate' | 'back' | 'scroll' | 'next' | 'previous' | 'menu';
export type ActionName<A extends string> = BuiltInAction | A;
export type ContextName<C extends string> = 'default' | C;
export type ActionPhase = 'press' | 'release' | 'repeat';

export type InputSource =
  | { readonly kind: 'gamepad'; readonly controllerId: string }
  | { readonly kind: 'keyboard' | 'pointer' | 'touch' | 'remote' | 'unknown' };

export interface InputSample {
  readonly control: string;
  readonly phase: ActionPhase;
  readonly source: InputSource;
  readonly time: number;
  readonly value?: number;
}

export interface ActionEvent<A extends string = never, C extends string = never> extends InputSample {
  readonly action: ActionName<A>;
  readonly context: ContextName<C>;
  readonly direction?: Direction;
}

export type ActionHandler<A extends string, C extends string> = (event: ActionEvent<A, C>) => boolean | void;

export interface Binding<A extends string = never, C extends string = never> {
  readonly context: ContextName<C>;
  readonly control: string;
  readonly action: ActionName<A>;
  readonly direction?: Direction;
  readonly repeat?: boolean;
}

export interface Mapping<A extends string = never, C extends string = never> {
  readonly version: 1;
  readonly bindings: readonly Binding<A, C>[];
}

export interface AdapterHost {
  /** True only when an action handler explicitly consumes the sample. */
  emit(sample: InputSample, revision?: number): boolean;
  /** Snapshot this value before reading a batch to fence it across context changes. */
  readonly revision: number;
  cancelControl(source: InputSource, control: string): void;
  reportSource(source: InputSource): void;
  forgetSource(source: InputSource): void;
}

export interface InputAdapter {
  start(host: AdapterHost): () => void;
}
