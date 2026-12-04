import * as THREE from 'three';
import type { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

/**
 * Zero-Server `file://` Offline Compatibility Bridge for OpenAnato.
 *
 * When `docs/index.html` is opened directly via double-click (`file:///...`), Chromium/Edge block
 * `fetch('./models/...')`, `XMLHttpRequest`, and `new Worker('blob:null/...')` due to opaque-origin CORS.
 *
 * This bridge activates ONLY when `window.location.protocol === 'file:'` (complete no-op on `http://` and `https://` / GitHub Pages):
 *  1. Intercepts relative local asset loads (`models/`, `draco/`, `poses/`) in `THREE.FileLoader` and `window.fetch`
 *     by dynamically injecting classic `<script src="./file-assets/<relPath>.js">` shims on demand.
 *  2. Overrides `DRACOLoader.decodeGeometry` to run `DracoDecoderModule` directly on the main thread
 *     (zero Web Worker, zero `blob:null` SecurityError).
 */

type AssetCallback = (base64: string) => void;

declare global {
  interface Window {
    __OA_ASSET__?: (key: string, base64: string) => void;
    DracoDecoderModule?: (config: { wasmBinary?: ArrayBuffer }) => Promise<DracoModule>;
  }
}

interface DracoModule {
  TRIANGULAR_MESH: number;
  POINT_CLOUD: number;
  DT_FLOAT32: number;
  DT_INT8: number;
  DT_INT16: number;
  DT_INT32: number;
  DT_UINT8: number;
  DT_UINT16: number;
  DT_UINT32: number;
  HEAPF32: Float32Array;
  Decoder: new () => {
    GetEncodedGeometryType(arr: Int8Array): number;
    DecodeArrayToMesh(arr: Int8Array, len: number, mesh: DracoGeometry): { ok(): boolean; error_msg(): string };
    DecodeArrayToPointCloud(arr: Int8Array, len: number, pc: DracoGeometry): { ok(): boolean; error_msg(): string };
    GetAttributeByUniqueId(geom: DracoGeometry, id: number): DracoAttribute;
    GetAttributeId(geom: DracoGeometry, type: number): number;
    GetAttribute(geom: DracoGeometry, id: number): DracoAttribute;
    GetTrianglesUInt32Array(geom: DracoGeometry, byteLength: number, ptr: number): void;
    GetAttributeDataArrayForAllPoints(
      geom: DracoGeometry,
      attr: DracoAttribute,
      dataType: number,
      byteLength: number,
      ptr: number
    ): void;
  };
  Mesh: new () => DracoGeometry;
  PointCloud: new () => DracoGeometry;
  _malloc(bytes: number): number;
  _free(ptr: number): void;
  destroy(obj: unknown): void;
  [key: string]: unknown;
}

interface DracoGeometry {
  ptr: number;
  num_faces(): number;
  num_points(): number;
}

interface DracoAttribute {
  num_components(): number;
}

const assetCache = new Map<string, Promise<Uint8Array>>();
const pendingCallbacks = new Map<string, AssetCallback[]>();
let installed = false;

export function isFileProtocol(): boolean {
  return typeof window !== 'undefined' && window.location.protocol === 'file:';
}

function normalizeLocalAssetKey(rawUrl: string): string | null {
  let clean = rawUrl.trim();
  if (!clean) return null;
  if (/^(https?:|data:|blob:)/i.test(clean)) return null;

  // Strip query/hash and resolve relative to document directory on file://
  clean = clean.split('?')[0].split('#')[0];
  if (clean.startsWith('file://')) {
    if (typeof window !== 'undefined' && window.location.href.startsWith('file://')) {
      const baseHref = new URL('.', window.location.href).href;
      if (clean.startsWith(baseHref)) {
        clean = clean.slice(baseHref.length);
      } else {
        const m = clean.match(/\/(models|draco|poses)\/([^/]+(?:\/[^/]+)*)$/i);
        if (!m) return null;
        clean = `${m[1]}/${m[2]}`;
      }
    } else {
      const m = clean.match(/\/(models|draco|poses)\/(.+)$/i);
      if (!m) return null;
      clean = `${m[1]}/${m[2]}`;
    }
  } else {
    clean = clean.replace(/^(\.\/|\/)+/, '');
  }

  if (/^(models|draco|poses)\//i.test(clean)) {
    return clean;
  }
  return null;
}

function decodeBase64ToUint8(base64: string): Uint8Array {
  const bin = atob(base64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export function loadLocalFileAsset(relPath: string): Promise<Uint8Array> {
  const existing = assetCache.get(relPath);
  if (existing) return existing;

  const promise = new Promise<Uint8Array>((resolve, reject) => {
    const list = pendingCallbacks.get(relPath) ?? [];
    list.push((b64) => {
      try {
        resolve(decodeBase64ToUint8(b64));
      } catch (err) {
        assetCache.delete(relPath);
        reject(err);
      }
    });
    pendingCallbacks.set(relPath, list);

    // Only inject the script tag once per key
    if (list.length === 1) {
      const script = document.createElement('script');
      script.src = `./file-assets/${relPath}.js`;
      script.async = true;
      script.onload = () => {
        script.remove();
        // If script ran cleanly, __OA_ASSET__ already resolved the callback; guard against missing payload
        if (pendingCallbacks.has(relPath)) {
          pendingCallbacks.delete(relPath);
          assetCache.delete(relPath);
          reject(new Error(`Offline asset payload missing for ${relPath}`));
        }
      };
      script.onerror = () => {
        script.remove();
        pendingCallbacks.delete(relPath);
        assetCache.delete(relPath);
        reject(new Error(`Failed to load offline script asset: ./file-assets/${relPath}.js`));
      };
      document.head.appendChild(script);
    }
  });

  assetCache.set(relPath, promise);
  // Evict large parsed .glb raw byte buffers once settled so ~45+ MB isn't retained permanently;
  // keep small repeatedly-read files (.wasm, .json) cached.
  if (relPath.endsWith('.glb')) {
    promise.then(
      () => assetCache.delete(relPath),
      () => assetCache.delete(relPath)
    );
  }
  return promise;
}

function loadClassicScriptOnce(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
    document.head.appendChild(script);
  });
}

/**
 * Installs the `file://` bridge for `window.fetch` and `THREE.FileLoader`.
 * Complete no-op on `http://` and `https://`!
 */
export function installFileProtocolBridge(): void {
  if (!isFileProtocol() || installed) return;
  installed = true;

  window.__OA_ASSET__ = (key: string, base64: string) => {
    const cbs = pendingCallbacks.get(key);
    if (!cbs) return;
    pendingCallbacks.delete(key);
    for (const cb of cbs) cb(base64);
  };

  // 1. Patch window.fetch for relative models/draco/poses requests (e.g. male_manifest.json)
  const origFetch = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const key = normalizeLocalAssetKey(urlStr);
    if (!key) return origFetch(input, init);

    return loadLocalFileAsset(key).then((bytes) => {
      const mime = key.endsWith('.json')
        ? 'application/json'
        : key.endsWith('.wasm')
          ? 'application/wasm'
          : key.endsWith('.js')
            ? 'application/javascript'
            : 'application/octet-stream';
      const copy = new Uint8Array(bytes.byteLength);
      copy.set(bytes);
      return new Response(copy.buffer, { status: 200, headers: { 'Content-Type': mime } });
    });
  };

  // 2. Patch THREE.FileLoader.prototype.load for GLTFLoader (.glb) on file://
  const origFileLoad = THREE.FileLoader.prototype.load;
  THREE.FileLoader.prototype.load = function patchedFileLoad(
    url: string,
    onLoad?: (response: string | ArrayBuffer) => void,
    onProgress?: (request: ProgressEvent) => void,
    onError?: (err: unknown) => void
  ) {
    const fullUrl = this.path ? `${this.path}${url}` : url;
    const key = normalizeLocalAssetKey(fullUrl);
    if (!key) {
      return origFileLoad.call(this, url, onLoad, onProgress, onError);
    }

    const respType = this.responseType || '';
    this.manager.itemStart(fullUrl);
    loadLocalFileAsset(key)
      .then((bytes) => {
        if (onProgress) {
          onProgress(new ProgressEvent('progress', { lengthComputable: true, loaded: bytes.byteLength, total: bytes.byteLength }));
        }
        if (respType === 'arraybuffer') {
          const copy = new ArrayBuffer(bytes.byteLength);
          new Uint8Array(copy).set(bytes);
          onLoad?.(copy);
        } else {
          const text = new TextDecoder('utf-8').decode(bytes);
          onLoad?.(respType === 'json' ? JSON.parse(text) : text);
        }
        this.manager.itemEnd(fullUrl);
      })
      .catch((err) => {
        onError?.(err);
        this.manager.itemError(fullUrl);
        this.manager.itemEnd(fullUrl);
      });

    return undefined as unknown as XMLHttpRequest;
  };
}

let mainThreadDracoPromise: Promise<DracoModule> | null = null;

function getMainThreadDraco(): Promise<DracoModule> {
  if (mainThreadDracoPromise) return mainThreadDracoPromise;
  mainThreadDracoPromise = (async () => {
    const [, wasmBytes] = await Promise.all([
      window.DracoDecoderModule ? Promise.resolve() : loadClassicScriptOnce('./draco/draco_wasm_wrapper.js'),
      loadLocalFileAsset('draco/draco_decoder.wasm'),
    ]);
    if (!window.DracoDecoderModule) {
      throw new Error('DracoDecoderModule failed to load from ./draco/draco_wasm_wrapper.js');
    }
    const wasmCopy = new ArrayBuffer(wasmBytes.byteLength);
    new Uint8Array(wasmCopy).set(wasmBytes);
    return window.DracoDecoderModule({ wasmBinary: wasmCopy });
  })().catch((err) => {
    mainThreadDracoPromise = null;
    throw err;
  });
  return mainThreadDracoPromise;
}

type TypedArrayCtor =
  | Float32ArrayConstructor
  | Int8ArrayConstructor
  | Int16ArrayConstructor
  | Int32ArrayConstructor
  | Uint8ArrayConstructor
  | Uint16ArrayConstructor
  | Uint32ArrayConstructor;

const TYPED_ARRAY_MAP: Record<string, TypedArrayCtor> = {
  Float32Array,
  Int8Array,
  Int16Array,
  Int32Array,
  Uint8Array,
  Uint16Array,
  Uint32Array,
};

function getDracoDataType(draco: DracoModule, ctor: TypedArrayCtor): number {
  switch (ctor) {
    case Float32Array: return draco.DT_FLOAT32;
    case Int8Array: return draco.DT_INT8;
    case Int16Array: return draco.DT_INT16;
    case Int32Array: return draco.DT_INT32;
    case Uint8Array: return draco.DT_UINT8;
    case Uint16Array: return draco.DT_UINT16;
    case Uint32Array: return draco.DT_UINT32;
    default: return draco.DT_FLOAT32;
  }
}

/**
 * Patches a Three.js DRACOLoader instance to decode Draco geometry directly on the main thread
 * when running under `file://` (avoiding Chromium's `new Worker('blob:null/...')` SecurityError).
 * Complete no-op on `http://` and `https://`!
 */
export function patchDracoForFileProtocol(dracoLoader: DRACOLoader): void {
  if (!isFileProtocol()) return;

  interface InternalDracoLoader {
    preload: () => InternalDracoLoader;
    _initDecoder: () => Promise<void>;
    decodeGeometry: (
      buffer: ArrayBuffer,
      taskConfig: {
        attributeIDs: Record<string, number | string>;
        attributeTypes: Record<string, string>;
        useUniqueIDs: boolean;
        vertexColorSpace: string;
      }
    ) => Promise<THREE.BufferGeometry>;
    _createGeometry: (geometryData: {
      index: { array: Uint32Array; itemSize: number } | null;
      attributes: Array<{ name: string; array: ArrayBufferView; itemSize: number; vertexColorSpace?: string }>;
    }) => THREE.BufferGeometry;
  }

  const loader = dracoLoader as unknown as InternalDracoLoader;
  loader._initDecoder = () => getMainThreadDraco().then(() => undefined);
  loader.preload = () => {
    void getMainThreadDraco();
    return loader;
  };
  loader.decodeGeometry = async (buffer, taskConfig) => {
    const draco = await getMainThreadDraco();
    const decoder = new draco.Decoder();
    let dracoGeometry: DracoGeometry | null = null;
    try {
      const array = new Int8Array(buffer);
      const geometryType = decoder.GetEncodedGeometryType(array);
      let status: { ok(): boolean; error_msg(): string };

      if (geometryType === draco.TRIANGULAR_MESH) {
        dracoGeometry = new draco.Mesh();
        status = decoder.DecodeArrayToMesh(array, array.byteLength, dracoGeometry);
      } else if (geometryType === draco.POINT_CLOUD) {
        dracoGeometry = new draco.PointCloud();
        status = decoder.DecodeArrayToPointCloud(array, array.byteLength, dracoGeometry);
      } else {
        throw new Error('OpenAnato Draco file:// decoder: unexpected geometry type');
      }

      if (!status.ok() || dracoGeometry.ptr === 0) {
        throw new Error(`OpenAnato Draco file:// decoding failed: ${status.error_msg()}`);
      }

      const geometryData: {
        index: { array: Uint32Array; itemSize: number } | null;
        attributes: Array<{ name: string; array: ArrayBufferView; itemSize: number; vertexColorSpace?: string }>;
      } = { index: null, attributes: [] };

      for (const attributeName in taskConfig.attributeIDs) {
        const ctor = TYPED_ARRAY_MAP[taskConfig.attributeTypes[attributeName]] || Float32Array;
        let attr: DracoAttribute;
        if (taskConfig.useUniqueIDs) {
          attr = decoder.GetAttributeByUniqueId(dracoGeometry, taskConfig.attributeIDs[attributeName] as number);
        } else {
          const attrId = decoder.GetAttributeId(dracoGeometry, draco[taskConfig.attributeIDs[attributeName] as string] as number);
          if (attrId === -1) continue;
          attr = decoder.GetAttribute(dracoGeometry, attrId);
        }

        const numComponents = attr.num_components();
        const numPoints = dracoGeometry.num_points();
        const numValues = numPoints * numComponents;
        const byteLength = numValues * ctor.BYTES_PER_ELEMENT;
        const dataType = getDracoDataType(draco, ctor);

        const ptr = draco._malloc(byteLength);
        let typedArr: ArrayBufferView;
        try {
          decoder.GetAttributeDataArrayForAllPoints(dracoGeometry, attr, dataType, byteLength, ptr);
          typedArr = new ctor(draco.HEAPF32.buffer, ptr, numValues).slice();
        } finally {
          draco._free(ptr);
        }

        const attrResult: { name: string; array: ArrayBufferView; itemSize: number; vertexColorSpace?: string } = {
          name: attributeName,
          array: typedArr,
          itemSize: numComponents,
        };
        if (attributeName === 'color') {
          attrResult.vertexColorSpace = taskConfig.vertexColorSpace;
        }
        geometryData.attributes.push(attrResult);
      }

      if (geometryType === draco.TRIANGULAR_MESH) {
        const numFaces = dracoGeometry.num_faces();
        const numIndices = numFaces * 3;
        const byteLength = numIndices * 4;
        const ptr = draco._malloc(byteLength);
        let index: Uint32Array;
        try {
          decoder.GetTrianglesUInt32Array(dracoGeometry, byteLength, ptr);
          index = new Uint32Array(draco.HEAPF32.buffer, ptr, numIndices).slice();
        } finally {
          draco._free(ptr);
        }
        geometryData.index = { array: index, itemSize: 1 };
      }

      return loader._createGeometry(geometryData);
    } finally {
      if (dracoGeometry) draco.destroy(dracoGeometry);
      draco.destroy(decoder);
    }
  };
}
