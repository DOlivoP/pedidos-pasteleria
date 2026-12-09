export type Channel = 'whatsapp' | 'facebook' | 'in-person'

export type Customer = {
    name: string
    phone: string
    channel: Channel
}

export type Cupcake = {
    kind: 'cupcake'
    quantity: number
    flavor: string
    filling: string
}

export type HomeDelivery = {
    method: 'delivery'
    address: string
}

export type Pickup = {
    method: 'pickup'
}

export type DeliveryMethod = HomeDelivery | Pickup

export type Tier = {
    flavor: string
    filling: string
}

export type Cake = {
    kind: 'cake'
    people: number
    shape: 'round' | 'sheet'
    tiers: Tier[]
}

export type IndividualCake = {
    kind: 'individual'
    quantity: number
    flavor: string
    filling: string
}

export type Product = Cupcake | Cake | IndividualCake

export type Payment = {
    amount: number
    paidAt: Date
    receivedBy: string
}

export type OrderStatus = 'pending' | 'delivered' | 'cancelled'

export type Order = {
    id: string
    customer: Customer
    products: Product[]
    design: string
    deliveryAt: Date
    delivery: DeliveryMethod
    totalPrice: number
    payments: Payment[]
    status: OrderStatus
    createdBy: string
    createdAt: Date
}
