import type { Script } from './model';

/** 되돌리기 스택 (FR-BO-09). JSON 스냅샷을 최대 100개까지 보관한다. */
export class History {
  private stack: string[] = [];
  constructor(private readonly limit = 100) {}

  snap(s: Script): void {
    this.stack.push(JSON.stringify(s));
    if (this.stack.length > this.limit) this.stack.shift();
  }

  /** 마지막 스냅샷을 꺼낸다. 없으면 null. */
  pop(): Script | null {
    const t = this.stack.pop();
    return t === undefined ? null : (JSON.parse(t) as Script);
  }

  get size(): number {
    return this.stack.length;
  }
}
