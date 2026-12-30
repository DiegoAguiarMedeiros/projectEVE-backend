
import { UniqueEntityID } from './UniqueEntityID';

const isEntity = (v: any): v is Entity<any> => {
  return v instanceof Entity;
};

export abstract class Entity<T> {
  protected readonly _id: UniqueEntityID;
  protected _version: number = 1;
  public readonly props: T;

  get value(): string {
    return `${this._id}`;
  }

  get version(): number {
    return this._version;
  }

  public setVersion(version: number): void {
    this._version = Number.isFinite(version) && version >= 1 ? Math.floor(version) : 1;
  }

  constructor(props: T, id?: UniqueEntityID) {
    this._id = id || new UniqueEntityID();
    this.props = props;
  }

  public equals(object?: Entity<T>): boolean {

    if (object == null || object == undefined) {
      return false;
    }

    if (this === object) {
      return true;
    }

    if (!isEntity(object)) {
      return false;
    }

    return this._id.equals(object._id);
  }
}