import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Order } from './entities/order.entity.js';
import { Customer } from '../customers/entities/customer.entity.js';
import { Book } from '../books/entities/book.entity.js';
import { OrderItem } from '../order-items/entities/order-item.entity.js';
import { CreateOrderDto } from './dto/create-order.dto.js';
import { DataSource } from 'typeorm';

@Injectable()
export class OrdersService {
  constructor(
    private readonly dataSource: DataSource
  ) {}

  // fungsi untuk menambahkan order baru
  async create(orderData: CreateOrderDto){
    //tulis kode disini
    return this.dataSource.transaction(
      async (manager) => {
        //cek apakah customer tersedia
        const customer = await manager.findOne(Customer, {
          where: { id: orderData.customerId }
        });

        if (!customer) {
          throw new NotFoundException('Customer tidak ditemukan');
        }

        //1. buat order baru
        const order = manager.create(Order, {
          customerId: orderData.customerId,
          orderNumber: orderData.orderNumber,
          shippingRecipientName: orderData.shippingRecipientName,
          shippingPhone: orderData.shippingPhone,
          shippingAddress: orderData.shippingAddress,
          shippingCity: orderData.shippingCity,
          shippingPostalCode: orderData.shippingPostalCode,
        });

        //2. simpan order
        const saveOrder = await manager.save(order);

        //3. membuat order detail untuk setiap item
        for(const item of orderData.items){
          //cek dulu apakah buku ada di databse
          const book = await manager.findOne(Book, {
            where: { id: item.bookId}
          });

          //jika buku tidak ditemukan
          if(!book){
            throw new Error(`Book with id ${item.bookId} not found`);
          }

          //periksa apakah stok buku cukup
          if (book.stock < item.quantity){
            throw new Error(`Not enough stock for book with id ${item.bookId}`);
          }

          //jika sok cukup, maka kurangi stok buku
          book.stock -= item.quantity;
          await manager.save(book);

          //buat order item
          const orderItem = manager.create(OrderItem, {
          order: saveOrder,
          book: book,
          quantity: item.quantity,
          price: book.price,
          subtotal: book.price * item.quantity,
          });

          await manager.save(OrderItem);
        }

        //kembalikan data order
        return saveOrder;
      }
    );
  }

  // menampilkan semua order
  async findAll() {
    return this.dataSource.getRepository(Order).find({
      relations: {
        customer: true,
        orderItems: {
          book: true,
        },
      },
    });
  }

  // menampilkan order berdasarkan ID
  async findById(id: string) {
    const order = await this.dataSource.getRepository(Order).findOne({
      where: { id },
      relations: {
        customer: true,
        orderItems: {
          book: true,
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order tidak ditemukan');
    }

    return order;
  }

  // mengubah data order
  async update(id: string, updateData: any) {
    const order = await this.findById(id);

    const updateOrder = this.dataSource
      .getRepository(Order)
      .merge(order, updateData);

    return this.dataSource.getRepository(Order).save(updateOrder);
  }

  // menghapus data order
  async remove(id: string) {
    const order = await this.findById(id);

    await this.dataSource.getRepository(Order).softRemove(order);

    return {
      message: 'Order berhasil dihapus',
    };
  }

}