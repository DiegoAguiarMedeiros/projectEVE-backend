
import { IDomainEvent } from "./IDomainEvent";
import { AggregateRoot } from "../AggregateRoot";
import { UniqueEntityID } from "../UniqueEntityID";

export class DomainEvents  {
  private static handlersMap: { [key: string]: Array<(event: IDomainEvent) => Promise<void> | void> } = {};
  private static markedAggregates: AggregateRoot<any>[] = [];

  /**
   * @method markAggregateForDispatch
   * @static
   * @desc Called by aggregate root objects that have created domain
   * events to eventually be dispatched when the infrastructure commits
   * the unit of work. 
   */

  public static markAggregateForDispatch(aggregate: AggregateRoot<any>): void {
    const aggregateFound = !!this.findMarkedAggregateByID(aggregate.id);
    if (!aggregateFound) {
      this.markedAggregates.push(aggregate);
    }
  }

  private static async dispatchAggregateEvents(aggregate: AggregateRoot<any>): Promise<void> {
    for (const event of aggregate.domainEvents) {
      await this.dispatch(event);
    }
  }

  private static removeAggregateFromMarkedDispatchList(aggregate: AggregateRoot<any>): void {
    const index = this.markedAggregates.findIndex((a) => a.equals(aggregate));
    this.markedAggregates.splice(index, 1);
  }

  private static findMarkedAggregateByID(id: UniqueEntityID): AggregateRoot<any> | null {
    let found: AggregateRoot<any> | null = null;
    for (let aggregate of this.markedAggregates) {
      if (aggregate.id.equals(id)) {
        found = aggregate;
      }
    }

    return found;
  }

  public static async dispatchEventsForAggregate(id: UniqueEntityID): Promise<void> {
    const aggregate = this.findMarkedAggregateByID(id);

    if (aggregate) {
      const events = [...aggregate.domainEvents];
      aggregate.clearEvents();
      this.removeAggregateFromMarkedDispatchList(aggregate);
      for (const event of events) {
        await this.dispatch(event);
      }
    }
  }

  public static asDomainEventHandler<T extends IDomainEvent>(
    handler: (event: T) => void | Promise<void>
  ): (event: IDomainEvent) => void | Promise<void> {
    return (event: IDomainEvent) => handler(event as T);
  }


  public static register(callback: (event: IDomainEvent) => Promise<void> | void, eventClassName: string): void {
    if (!this.handlersMap.hasOwnProperty(eventClassName)) {
      this.handlersMap[eventClassName] = [];
    }
    this.handlersMap[eventClassName].push(callback);
  }

  public static clearHandlers(): void {
    this.handlersMap = {};
  }

  public static clearMarkedAggregates(): void {
    this.markedAggregates = [];
  }

  private static async dispatch(event: IDomainEvent): Promise<void> {
    const eventClassName: string = event.constructor.name;

    if (this.handlersMap.hasOwnProperty(eventClassName)) {
      const handlers: any[] = this.handlersMap[eventClassName];
      for (const handler of handlers) {
        await handler(event);
      }
    }
  }
}