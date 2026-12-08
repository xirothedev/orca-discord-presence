declare module "orca" {
  export type JsonValue =
    | string
    | number
    | boolean
    | null
    | JsonValue[]
    | { [key: string]: JsonValue | undefined };

  export interface Disposable {
    dispose(): void;
  }
  export interface Atom<T> {
    readonly __atom?: T;
  }
  export interface ReadonlyAtom<T> {
    readonly __readonlyAtom?: T;
  }
  export function atom<T>(initial: T): Atom<T>;
  export function read<T>(source: Atom<T> | ReadonlyAtom<T>): T;
  export function set<T>(target: Atom<T>, value: T): void;
  export function update<T>(target: Atom<T>, updater: (previous: T) => T): void;

  export interface PanelContext {
    subscriptions: Disposable[];
    signal: AbortSignal;
    visible: boolean;
    panel: { id: string };
  }

  export interface PluginRequests {}
  export interface PluginPanelEvents {}
  export type PluginRequestInput<K extends keyof PluginRequests> =
    PluginRequests[K] extends { input: infer I } ? I : undefined;
  export type PluginRequestOutput<K extends keyof PluginRequests> =
    PluginRequests[K] extends { output: infer O } ? O : null;

  export interface PluginBridgeApi {
    request<K extends keyof PluginRequests>(
      name: K,
      ...args: undefined extends PluginRequestInput<K>
        ? []
        : [PluginRequestInput<K>]
    ): Promise<PluginRequestOutput<K>>;
    request(name: string, ...args: unknown[]): Promise<JsonValue>;
    on<K extends keyof PluginPanelEvents>(
      event: K,
      handler: (payload: PluginPanelEvents[K]) => void,
    ): Disposable;
    on(event: string, handler: (payload: JsonValue) => void): Disposable;
  }
  export const plugin: PluginBridgeApi;

  export interface SettingsApi {
    get(): Promise<Record<string, JsonValue>>;
    get(key: string): Promise<JsonValue | undefined>;
    set(key: string, value: JsonValue): Promise<void>;
    onDidChange(listener: (change: { key: string }) => void): Disposable;
  }
  export const settings: SettingsApi;

  export function on(
    event: string,
    handler: (payload: any) => void,
  ): Disposable;

  export type OrcaNode =
    | JSX.Element
    | string
    | number
    | boolean
    | null
    | undefined
    | readonly OrcaNode[];
  type GenericProps = {
    children?: OrcaNode;
    [key: string]: unknown;
  };
  type GenericComponent = (props: GenericProps) => JSX.Element;
  export type InputProps = GenericProps & {
    label: string;
    value?: string;
    invalid?: boolean;
    onChange?: (value: string) => void;
    onSubmit?: (value: string) => void;
  };
  export type SelectProps = GenericProps & {
    label: string;
    value?: string;
    options: readonly { value: string; label: string; disabled?: boolean }[];
    onChange?: (value: string) => void;
  };
  export type SwitchProps = GenericProps & {
    label: string;
    checked?: boolean;
    onChange?: (checked: boolean) => void;
  };
  export const Badge: GenericComponent;
  export const Button: GenericComponent;
  export const Callout: GenericComponent;
  export const Card: GenericComponent;
  export const Collapsible: GenericComponent;
  export const Heading: GenericComponent;
  export const Input: (props: InputProps) => JSX.Element;
  export const KeyValue: GenericComponent;
  export const Row: GenericComponent;
  export const Select: (props: SelectProps) => JSX.Element;
  export const Stack: GenericComponent;
  export const Switch: (props: SwitchProps) => JSX.Element;
  export const Text: GenericComponent;
  export const Textarea: (props: InputProps & { rows?: number }) => JSX.Element;
}

declare global {
  namespace JSX {
    interface Element {
      readonly __orcaElement?: symbol;
    }
    interface ElementChildrenAttribute {
      children: {};
    }
    interface IntrinsicElements {
      [name: string]: any;
    }
  }
}
